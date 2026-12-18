import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { navigateTo } from "../../services/navigation.ts";
import { apiRequest, type ApiRequest } from "../../services/api/client.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { fetchCurrentUser, fetchSession, loginUrl, logoutSession } from "./auth-api.ts";
import { AuthContext, type AuthStatus } from "./auth-state.ts";
import type { AuthUser } from "./types.ts";

type AuthState = {
  status: AuthStatus;
  user: AuthUser | null;
  error: ApiError | null;
};

const loadingState: AuthState = { status: "loading", user: null, error: null };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(loadingState);
  const [logoutPending, setLogoutPending] = useState(false);
  const csrfRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const logoutLock = useRef(false);

  const openRequest = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    return controller;
  }, []);

  const load = useCallback(async (controller: AbortController) => {
    try {
      const session = await fetchSession(controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      if (!session.authenticated) {
        csrfRef.current = null;
        setState({ status: "anonymous", user: null, error: null });
        return;
      }
      const currentUser = await fetchCurrentUser(controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      if (currentUser.subject !== session.subject || currentUser.issuer !== session.issuer) {
        throw new ApiError({
          kind: "http",
          status: 200,
          code: "invalid_response",
          message: "The session identity did not match.",
          requestId: null,
        });
      }
      csrfRef.current = session.csrfToken;
      setState({
        status: "authenticated",
        user: {
          subject: currentUser.subject,
          issuer: currentUser.issuer,
          displayName: currentUser.displayName,
          permissions: currentUser.isActive && session.isActive ? session.permissions : [],
          expiresAt: session.expiresAt,
          isActive: currentUser.isActive && session.isActive,
        },
        error: null,
      });
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) {
        return;
      }
      const apiError = asApiError(error);
      if (apiError.kind === "unauthorized") {
        csrfRef.current = null;
        setState({ status: "anonymous", user: null, error: apiError });
        return;
      }
      setState((current) => {
        if (current.status === "authenticated") {
          return { ...current, error: apiError };
        }
        csrfRef.current = null;
        return { status: "error", user: null, error: apiError };
      });
    }
  }, []);

  useEffect(() => {
    const controller = openRequest();
    // The response is the only place that can know whether a session exists.
    // oxlint-disable-next-line react/set-state-in-effect
    void load(controller);
    return () => abortRef.current?.abort();
  }, [load, openRequest]);

  const refresh = useCallback(async () => {
    setState((current) =>
      current.status === "authenticated" ? { ...current, error: null } : loadingState,
    );
    await load(openRequest());
  }, [load, openRequest]);

  const callApi = useCallback(async (request: ApiRequest) => {
    const method = request.method ?? "GET";
    const mutating = method !== "GET";
    if (mutating && !csrfRef.current) {
      throw new ApiError({
        kind: "forbidden",
        status: 403,
        code: "csrf_required",
        message: "A CSRF token is required.",
        requestId: null,
      });
    }
    try {
      return await apiRequest({
        ...request,
        csrfToken: mutating ? (csrfRef.current ?? undefined) : undefined,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }
      const apiError = asApiError(error);
      if (apiError.kind === "unauthorized") {
        csrfRef.current = null;
        setState({ status: "anonymous", user: null, error: apiError });
      }
      throw apiError;
    }
  }, []);

  const login = useCallback(() => {
    navigateTo(loginUrl());
  }, []);

  const logout = useCallback(async () => {
    if (logoutLock.current) {
      return;
    }
    const csrfToken = csrfRef.current;
    if (!csrfToken) {
      setState((current) => ({
        ...current,
        error: new ApiError({
          kind: "forbidden",
          status: 403,
          code: "csrf_required",
          message: "A CSRF token is required.",
          requestId: null,
        }),
      }));
      return;
    }
    logoutLock.current = true;
    setLogoutPending(true);
    try {
      const destination = await logoutSession(csrfToken);
      csrfRef.current = null;
      setState({ status: "anonymous", user: null, error: null });
      navigateTo(destination);
    } catch (error) {
      const apiError = asApiError(error);
      if (apiError.kind === "unauthorized" || apiError.code === "invalid_response") {
        csrfRef.current = null;
        setState({ status: "anonymous", user: null, error: apiError });
        return;
      }
      setState((current) =>
        current.status === "authenticated"
          ? { ...current, error: apiError }
          : { status: "error", user: null, error: apiError },
      );
    } finally {
      logoutLock.current = false;
      setLogoutPending(false);
    }
  }, []);

  const value = useMemo(
    () => ({
      status: state.status,
      user: state.user,
      permissions: state.user?.permissions ?? [],
      error: state.error,
      logoutPending,
      login,
      logout,
      refresh,
      callApi,
    }),
    [state, logoutPending, login, logout, refresh, callApi],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

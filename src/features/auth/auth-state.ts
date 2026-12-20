import { createContext, useContext } from "react";
import type { ApiError } from "../../services/api/errors.ts";
import type { ApiRequest } from "../../services/api/client.ts";
import type { AuthUser } from "./types.ts";

export type AuthStatus = "loading" | "anonymous" | "authenticated" | "error";

export type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  permissions: readonly string[];
  error: ApiError | null;
  sessionEnded: boolean;
  logoutPending: boolean;
  login: () => void;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  callApi: (request: ApiRequest) => Promise<unknown>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used within AuthProvider.");
  }
  return value;
}

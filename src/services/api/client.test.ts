import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "./client.ts";
import { isAbortError } from "./errors.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function installFetch(response: Response | Error): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => {
    if (response instanceof Error) {
      throw response;
    }
    return response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function requestInit(): RequestInit {
  const call = vi.mocked(fetch).mock.calls.at(-1);
  if (!call) {
    throw new Error("fetch was not called");
  }
  return (call[1] as RequestInit | undefined) ?? {};
}

describe("apiRequest", () => {
  it("sends cookies and does not attach an authorization header", async () => {
    installFetch(jsonResponse({ authenticated: false }));
    await apiRequest({ path: "/api/v1/auth/session", csrfToken: "not-for-a-get" });
    const init = requestInit();
    const headers = new Headers(init.headers);
    expect(init.credentials).toBe("include");
    expect(init.cache).toBe("no-store");
    expect(init.redirect).toBe("error");
    expect(headers.get("Authorization")).toBeNull();
    expect(headers.get("X-CSRF-Token")).toBeNull();
    expect(String(vi.mocked(fetch).mock.calls[0]?.[0])).toBe(
      "http://127.0.0.1:8000/api/v1/auth/session",
    );
  });

  it("sends the CSRF header once on a cookie mutation", async () => {
    installFetch(jsonResponse({ end_session_url: "http://127.0.0.1:5173/" }));
    await apiRequest({
      path: "/api/v1/auth/logout",
      method: "POST",
      csrfToken: "csrf-test-value",
    });
    const init = requestInit();
    const headers = new Headers(init.headers);
    expect(init.method).toBe("POST");
    expect(init.body).toBeUndefined();
    expect(headers.get("X-CSRF-Token")).toBe("csrf-test-value");
    expect(headers.get("Authorization")).toBeNull();
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it("classifies 401 and 403 without retrying", async () => {
    installFetch(
      jsonResponse(
        {
          error: {
            code: "unauthenticated",
            message: "Authentication is required.",
            request_id: "req-401",
          },
        },
        401,
      ),
    );
    await expect(apiRequest({ path: "/api/v1/auth/me" })).rejects.toMatchObject({
      kind: "unauthorized",
      status: 401,
      code: "unauthenticated",
      requestId: "req-401",
    });
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);

    installFetch(
      jsonResponse(
        {
          error: {
            code: "forbidden",
            message: "You do not have permission to perform this action.",
            request_id: "req-403",
          },
        },
        403,
      ),
    );
    await expect(
      apiRequest({ path: "/api/v1/auth/logout", method: "POST", csrfToken: "csrf-test-value" }),
    ).rejects.toMatchObject({
      kind: "forbidden",
      status: 403,
      code: "forbidden",
      requestId: "req-403",
    });
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it("classifies an HTTP envelope and a connectivity failure without retrying", async () => {
    installFetch(
      jsonResponse(
        {
          error: {
            code: "internal_error",
            message: "An unexpected error occurred.",
            request_id: "req-500",
          },
        },
        500,
      ),
    );
    await expect(
      apiRequest({ path: "/api/v1/auth/logout", method: "POST", csrfToken: "csrf-test-value" }),
    ).rejects.toMatchObject({
      kind: "http",
      code: "internal_error",
      requestId: "req-500",
    });
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);

    installFetch(new TypeError("Failed to fetch"));
    await expect(apiRequest({ path: "/api/v1/auth/session" })).rejects.toMatchObject({
      kind: "network",
      status: 0,
      code: "network_error",
    });
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  });

  it("keeps an aborted request from being reported as a connectivity failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("Aborted", "AbortError");
      }),
    );
    const error: unknown = await apiRequest({ path: "/api/v1/auth/session" }).catch(
      (caught: unknown) => caught,
    );
    expect(isAbortError(error)).toBe(true);
  });

  it("uses a generic code when the error body is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("bad gateway", {
            status: 502,
            headers: { "content-type": "text/html" },
          }),
      ),
    );
    await expect(apiRequest({ path: "/api/v1/auth/session" })).rejects.toMatchObject({
      kind: "http",
      status: 502,
      code: "http_error",
    });
  });
});

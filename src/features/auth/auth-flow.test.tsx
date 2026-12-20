import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "../../app/router/index.tsx";
import { messages } from "../../i18n/messages.ts";
import { navigateTo } from "../../services/navigation.ts";
import { ThemeProvider } from "../../preferences/ThemeProvider.tsx";
import { AuthProvider } from "./AuthProvider.tsx";

vi.mock("../../services/navigation.ts", () => ({
  navigateTo: vi.fn(),
}));

const issuer = "http://localhost:8081/keycloak/realms/ide";
const endSessionUrl =
  "http://localhost:8081/keycloak/realms/ide/protocol/openid-connect/logout?client_id=ide-bff&post_logout_redirect_uri=http%3A%2F%2F127.0.0.1%3A5173";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function sessionBody(
  permissions: readonly string[],
  displayName?: string | null,
): Record<string, unknown> {
  return {
    authenticated: true,
    subject: "user-1",
    issuer,
    permissions,
    csrf_token: "csrf-test-value",
    expires_at: "2026-12-10T03:00:00Z",
    access_token: "secret-access-token",
    refresh_token: "secret-refresh-token",
    id_token: "secret-id-token",
    ...(displayName === undefined ? {} : { display_name: displayName }),
  };
}

function userBody(permissions: readonly string[], displayName?: string | null): Record<string, unknown> {
  return {
    subject: "user-1",
    issuer,
    permissions,
    ...(displayName === undefined ? {} : { display_name: displayName }),
  };
}

function installFetch(handlers: {
  session: () => Response | Promise<Response>;
  me?: () => Response | Promise<Response>;
  logout?: (init?: RequestInit) => Response | Promise<Response>;
}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/session")) {
      return handlers.session();
    }
    if (url.endsWith("/api/v1/auth/me")) {
      if (!handlers.me) {
        throw new Error(`unexpected ${url}`);
      }
      return handlers.me();
    }
    if (url.endsWith("/api/v1/auth/logout")) {
      if (!handlers.logout) {
        throw new Error(`unexpected ${url}`);
      }
      return handlers.logout(init);
    }
    if (url.includes("/api/v1/data-sources")) {
      return jsonResponse({ items: [], limit: 20, offset: 0, total: 0 });
    }
    throw new Error(`unexpected ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  return render(
    <ThemeProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe("browser session", () => {
  beforeEach(() => {
    vi.mocked(navigateTo).mockReset();
  });

  afterEach(() => {
    const rendered = document.body.textContent ?? "";
    expect(rendered).not.toContain("secret-access-token");
    expect(rendered).not.toContain("secret-refresh-token");
    expect(rendered).not.toContain("secret-id-token");
    expect(rendered).not.toContain("csrf-test-value");
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it("shows the public page when the application starts without a session", async () => {
    installFetch({ session: () => jsonResponse({ authenticated: false }) });
    renderAt("/");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.login })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.login })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.administration })).not.toBeInTheDocument();
    expect(screen.queryByText(/visor cartográfico/)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: messages.connectionsTitle })).not.toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("starts the backend login from the header without opening the access page", async () => {
    const fetchMock = installFetch({
      session: () => jsonResponse({ authenticated: false }),
    });
    const user = userEvent.setup();
    renderAt("/");
    await user.click(await screen.findByRole("button", { name: messages.login }));
    expect(navigateTo).toHaveBeenCalledTimes(1);
    expect(navigateTo).toHaveBeenCalledWith("http://127.0.0.1:8000/api/v1/auth/login");
    expect(screen.queryByRole("heading", { name: messages.loginTitle })).not.toBeInTheDocument();
    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(urls.some((url) => url.includes("/auth/login"))).toBe(false);
  });

  it("does not render a protected screen before the session is resolved", async () => {
    let resolveSession: (response: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveSession = resolve;
          }),
      ),
    );
    renderAt("/admin");
    expect(screen.getByRole("status")).toHaveTextContent(messages.checkingSession);
    expect(screen.queryByRole("heading", { name: messages.adminTitle })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: messages.connectionsTitle }),
    ).not.toBeInTheDocument();
    resolveSession(jsonResponse({ authenticated: false }));
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: messages.loginTitle })).not.toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("navigates to the backend login and does not call the identity provider directly", async () => {
    const fetchMock = installFetch({
      session: () => jsonResponse({ authenticated: false }),
    });
    const user = userEvent.setup();
    renderAt("/acceso");
    expect(await screen.findByRole("heading", { name: messages.loginTitle })).toBeInTheDocument();
    expect(screen.queryByText(/tokens del proveedor/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.activateDark })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.activateLight })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.login }));
    expect(navigateTo).toHaveBeenCalledTimes(1);
    expect(navigateTo).toHaveBeenCalledWith("http://127.0.0.1:8000/api/v1/auth/login");
    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(urls.some((url) => url.includes("/auth/login"))).toBe(false);
  });

  it("shows the login failure returned by the backend without starting another redirect", async () => {
    installFetch({ session: () => jsonResponse({ authenticated: false }) });
    renderAt("/?error=login_failed");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.loginFailed);
    expect(screen.getByRole("heading", { name: messages.loginTitle })).toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("restores an existing session and its permissions", async () => {
    installFetch({
      session: () => jsonResponse(sessionBody(["data_sources:manage"])),
      me: () => jsonResponse(userBody(["data_sources:manage"])),
    });
    renderAt("/admin");
    expect(await screen.findByRole("heading", { name: messages.accountName })).toBeInTheDocument();
    const identity = screen.getByText(messages.signedInAs).closest("p");
    expect(identity).toHaveTextContent(messages.accountName);
    expect(identity).not.toHaveTextContent("user-1");
    expect(screen.getByText(messages.permissionSources)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: messages.permissions })).toBeInTheDocument();
    expect(screen.getByLabelText(`1 ${messages.permissions}`)).toHaveTextContent("1");
    expect(screen.getByText(messages.technicalDetails).closest("details")).not.toHaveAttribute("open");
    expect(screen.getByText("data_sources:manage")).toBeInTheDocument();
    expect(screen.getAllByText(messages.permissions)).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: messages.adminTitle })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.connections })).toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("shows a presentation name and keeps the subject as a technical field", async () => {
    installFetch({
      session: () => jsonResponse(sessionBody(["data_sources:manage"], "Ana Pérez")),
      me: () => jsonResponse(userBody(["data_sources:manage"], "Ana Pérez")),
    });
    renderAt("/admin");
    const identity = (await screen.findByText(messages.signedInAs)).closest("p");
    expect(identity).toHaveTextContent("Ana Pérez");
    expect(identity).not.toHaveTextContent("user-1");
    expect(screen.getByRole("heading", { name: "Ana Pérez" })).toBeInTheDocument();
    expect(screen.getByText(messages.userActive)).toBeInTheDocument();
    expect(screen.getByText(messages.technicalDetails).closest("details")?.textContent).toContain("user-1");
    expect(screen.getByRole("table").textContent).toContain("user-1");
  });

  it("does not use the subject as the visible account name", async () => {
    installFetch({
      session: () => jsonResponse(sessionBody(["data_sources:manage"], "user-1")),
      me: () => jsonResponse(userBody(["data_sources:manage"], "user-1")),
    });
    renderAt("/");
    const identity = (await screen.findByText(messages.signedInAs)).closest("p");
    expect(identity).toHaveTextContent(messages.accountName);
    expect(identity).not.toHaveTextContent("user-1");
    expect(screen.queryByText("user-1")).not.toBeInTheDocument();
  });

  it("sends an authenticated user away from the login screen", async () => {
    installFetch({
      session: () => jsonResponse(sessionBody(["data_sources:manage"])),
      me: () => jsonResponse(userBody(["data_sources:manage"])),
    });
    renderAt("/acceso");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("keeps a protected route unavailable until the user has the required permission", async () => {
    installFetch({
      session: () => jsonResponse(sessionBody(["data_resources:discover"])),
      me: () => jsonResponse(userBody(["data_resources:discover"])),
    });
    renderAt("/admin/conexiones");
    expect(await screen.findByRole("heading", { name: messages.forbiddenTitle })).toBeInTheDocument();
    expect(screen.queryByText(messages.sectionPending)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.connections })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.resources })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.records })).toBeInTheDocument();
  });

  it("shows the connection list when the session includes the required permission", async () => {
    installFetch({
      session: () => jsonResponse(sessionBody(["data_sources:manage"])),
      me: () => jsonResponse(userBody(["data_sources:manage"])),
    });
    renderAt("/admin/conexiones");
    expect(await screen.findByText(messages.connectionsEmpty)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: messages.connectionsTitle })).toBeInTheDocument();
    expect(screen.queryByText(messages.sectionPending)).not.toBeInTheDocument();
  });

  it("hides administration links when the session has no permissions", async () => {
    installFetch({
      session: () => jsonResponse(sessionBody([])),
      me: () => jsonResponse(userBody([])),
    });
    renderAt("/admin");
    expect(await screen.findByText(messages.noPermissions)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.connections })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.resources })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.records })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.datasets })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.users })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.profiles })).not.toBeInTheDocument();
  });

  it("shows administration to a partial session and hides it without workspace permissions", async () => {
    installFetch({
      session: () => jsonResponse(sessionBody(["data_resources:discover"])),
      me: () => jsonResponse(userBody(["data_resources:discover"])),
    });
    const discoverView = renderAt("/");
    expect(await screen.findByRole("link", { name: messages.administration })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ir a la administración" })).not.toBeInTheDocument();
    discoverView.unmount();

    installFetch({
      session: () => jsonResponse(sessionBody([])),
      me: () => jsonResponse(userBody([])),
    });
    renderAt("/");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.administration })).not.toBeInTheDocument();
  });

  it("treats 401 as a signed-out session", async () => {
    installFetch({
      session: () => jsonResponse(sessionBody(["data_sources:manage"])),
      me: () =>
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
    });
    renderAt("/admin");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(messages.sessionEnded);
    expect(screen.queryByRole("heading", { name: messages.loginTitle })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: messages.accountName })).not.toBeInTheDocument();
    expect(screen.queryByText(/Authentication is required/i)).not.toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("reports a connectivity failure and does not redirect to login", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(jsonResponse({ authenticated: false }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    renderAt("/");
    expect(await screen.findByRole("heading", { name: messages.statusErrorTitle })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(messages.networkError);
    expect(screen.queryByRole("button", { name: messages.login })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.retry }));
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows an HTTP error from the backend envelope", async () => {
    installFetch({
      session: () =>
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
    });
    renderAt("/");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.requestFailed);
    expect(screen.getByRole("alert")).toHaveTextContent("req-500");
    expect(screen.queryByText(/unexpected error occurred/i)).not.toBeInTheDocument();
  });

  it("logs out with the CSRF header and opens only an http(s) end-session URL", async () => {
    const fetchMock = installFetch({
      session: () => jsonResponse(sessionBody(["data_sources:manage"])),
      me: () => jsonResponse(userBody(["data_sources:manage"])),
      logout: () => jsonResponse({ end_session_url: endSessionUrl }),
    });
    const user = userEvent.setup();
    renderAt("/");
    await user.click(await screen.findByRole("button", { name: messages.logout }));
    const dialog = await screen.findByRole("alertdialog", { name: messages.logout });
    expect(dialog).toHaveTextContent(messages.logoutBody);
    expect(fetchMock.mock.calls.filter((call) => String(call[0]).includes("/auth/logout"))).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: messages.logout }));
    expect(navigateTo).toHaveBeenCalledWith(endSessionUrl);
    const logoutCall = fetchMock.mock.calls.find((call) =>
      String(call[0]).endsWith("/api/v1/auth/logout"),
    );
    expect(logoutCall).toBeDefined();
    const init = logoutCall?.[1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect(new Headers(init.headers).get("X-CSRF-Token")).toBe("csrf-test-value");
    expect(new Headers(init.headers).get("Authorization")).toBeNull();
    expect(fetchMock.mock.calls.filter((call) => String(call[0]).includes("/auth/logout"))).toHaveLength(
      1,
    );
  });

  it("cancels logout and sends only one request after confirmation", async () => {
    let release: (value: Response) => void = () => undefined;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const fetchMock = installFetch({
      session: () => jsonResponse(sessionBody(["data_sources:manage"])),
      me: () => jsonResponse(userBody(["data_sources:manage"])),
      logout: () => pending,
    });
    const user = userEvent.setup();
    renderAt("/");
    await user.click(await screen.findByRole("button", { name: messages.logout }));
    await user.click(screen.getByRole("button", { name: messages.cancel }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.filter((call) => String(call[0]).includes("/auth/logout"))).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: messages.logout }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.filter((call) => String(call[0]).includes("/auth/logout"))).toHaveLength(0);
    expect(navigateTo).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: messages.logout }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: messages.logout }));
    const working = await screen.findByRole("button", { name: messages.working });
    expect(working).toBeDisabled();
    await user.click(working);
    expect(fetchMock.mock.calls.filter((call) => String(call[0]).includes("/auth/logout"))).toHaveLength(1);
    release(jsonResponse({ end_session_url: endSessionUrl }));
    await vi.waitFor(() => {
      expect(navigateTo).toHaveBeenCalledWith(endSessionUrl);
    });
    expect(fetchMock.mock.calls.filter((call) => String(call[0]).includes("/auth/logout"))).toHaveLength(1);
  });

  it("keeps the session when logout is rejected with 403", async () => {
    installFetch({
      session: () => jsonResponse(sessionBody(["data_sources:manage"])),
      me: () => jsonResponse(userBody(["data_sources:manage"])),
      logout: () =>
        jsonResponse(
          {
            error: {
              code: "csrf_required",
              message: "A CSRF token is required.",
              request_id: "req-9",
            },
          },
          403,
        ),
    });
    const user = userEvent.setup();
    renderAt("/");
    await user.click(await screen.findByRole("button", { name: messages.logout }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: messages.logout }));
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.csrfRequired);
    expect(screen.getByRole("button", { name: messages.logout })).toBeInTheDocument();
    expect(screen.getByText(messages.accountName)).toBeInTheDocument();
    expect(screen.queryByText("user-1")).not.toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("does not open an end-session URL that is not http(s)", async () => {
    installFetch({
      session: () => jsonResponse(sessionBody(["data_sources:manage"])),
      me: () => jsonResponse(userBody(["data_sources:manage"])),
      logout: () => jsonResponse({ end_session_url: "javascript:alert(1)" }),
    });
    const user = userEvent.setup();
    renderAt("/");
    await user.click(await screen.findByRole("button", { name: messages.logout }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: messages.logout }));
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.invalidResponse);
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("ends the session when the tab becomes visible and the cookie is gone", async () => {
    let authenticated = true;
    installFetch({
      session: () =>
        authenticated
          ? jsonResponse(sessionBody(["data_sources:manage"]))
          : jsonResponse({ authenticated: false }),
      me: () => jsonResponse(userBody(["data_sources:manage"])),
    });
    renderAt("/admin");
    expect(await screen.findByRole("heading", { name: messages.accountName })).toBeInTheDocument();
    authenticated = false;
    window.dispatchEvent(new Event("focus"));
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(messages.sessionEnded);
    expect(screen.queryByRole("heading", { name: messages.loginTitle })).not.toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("keeps the session when focus revalidation fails on the network", async () => {
    const fetchMock = installFetch({
      session: () => jsonResponse(sessionBody(["data_sources:manage"])),
      me: () => jsonResponse(userBody(["data_sources:manage"])),
    });
    renderAt("/admin");
    expect(await screen.findByRole("heading", { name: messages.accountName })).toBeInTheDocument();
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => {
      expect(fetchMock.mock.calls.some((call) => String(call[0]).endsWith("/api/v1/auth/session"))).toBe(
        true,
      );
    });
    expect(screen.getByRole("heading", { name: messages.accountName })).toBeInTheDocument();
    expect(screen.queryByText(messages.sessionEnded)).not.toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("renders the unknown route", async () => {
    installFetch({ session: () => jsonResponse({ authenticated: false }) });
    renderAt("/no-existe");
    expect(screen.getByRole("heading", { name: messages.notFoundTitle })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.activateDark })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.activateLight })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: messages.publicTitle })).not.toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
  });
});

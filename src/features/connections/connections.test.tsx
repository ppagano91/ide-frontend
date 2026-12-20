import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "../../app/router/index.tsx";
import { messages } from "../../i18n/messages.ts";
import { navigateTo } from "../../services/navigation.ts";
import { ThemeProvider } from "../../preferences/ThemeProvider.tsx";
import { AuthProvider } from "../auth/AuthProvider.tsx";

vi.mock("../../services/navigation.ts", () => ({
  navigateTo: vi.fn(),
}));

const issuer = "http://localhost:8081/keycloak/realms/ide";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function emptyResponse(status: number): Response {
  return new Response(null, { status });
}

function errorBody(code: string, message: string, status: number): Response {
  return jsonResponse(
    { error: { code, message, request_id: "req-data" } },
    status,
  );
}

function sourceBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 7,
    name: "catastro",
    host: "10.1.1.8",
    port: 5432,
    database_name: "geo",
    username: "lector",
    credential_reference: "local:source-7",
    is_active: false,
    created_at: "2026-12-10T12:00:00Z",
    updated_at: "2026-12-10T12:30:00Z",
    password: "stored-secret",
    ...overrides,
  };
}

function sessionResponse(permissions: readonly string[]): Response {
  return jsonResponse({
    authenticated: true,
    subject: "user-1",
    issuer,
    permissions,
    csrf_token: "csrf-test-value",
    expires_at: "2026-12-10T03:00:00Z",
    access_token: "secret-access-token",
  });
}

function installFetch(options: {
  permissions?: readonly string[];
  anonymous?: boolean;
  dataSource?: (url: string, init?: RequestInit) => Response | Promise<Response>;
}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/session")) {
      if (options.anonymous) {
        return jsonResponse({ authenticated: false });
      }
      return sessionResponse(options.permissions ?? ["data_sources:manage"]);
    }
    if (url.endsWith("/api/v1/auth/me")) {
      return jsonResponse({
        subject: "user-1",
        issuer,
        permissions: options.permissions ?? ["data_sources:manage"],
      });
    }
    if (url.includes("/authorized-schemas") && (init?.method === undefined || init.method === "GET")) {
      return jsonResponse({ items: [] });
    }
    if (url.includes("/api/v1/data-sources")) {
      if (!options.dataSource) {
        throw new Error(`unexpected ${url}`);
      }
      return options.dataSource(url, init);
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

function dataCalls(fetchMock: ReturnType<typeof installFetch>) {
  return fetchMock.mock.calls.filter((call) => String(call[0]).includes("/api/v1/data-sources"));
}

function requestBody(init: RequestInit | undefined): unknown {
  return JSON.parse(String(init?.body));
}

function requireInit(call: readonly unknown[] | undefined): RequestInit {
  const init = call?.[1];
  if (!init || typeof init !== "object") {
    throw new Error("Missing request.");
  }
  return init as RequestInit;
}

async function fillCreateForm() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(messages.name), "catastro");
  await user.type(screen.getByLabelText(messages.host), "10.1.1.8");
  await user.type(screen.getByLabelText(messages.databaseName), "geo");
  await user.type(screen.getByLabelText(messages.username), "lector");
  await user.type(screen.getByLabelText(messages.password), "clave-nueva");
  return user;
}

describe("connection administration", () => {
  beforeEach(() => {
    vi.mocked(navigateTo).mockReset();
  });

  afterEach(() => {
    const rendered = document.body.textContent ?? "";
    expect(rendered).not.toContain("stored-secret");
    expect(rendered).not.toContain("secret-access-token");
    expect(rendered).not.toContain("csrf-test-value");
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it("sends an anonymous visitor from administration to the public home", async () => {
    const fetchMock = installFetch({ anonymous: true });
    renderAt("/admin/conexiones");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: messages.loginTitle })).not.toBeInTheDocument();
    expect(screen.queryByText(messages.sessionEnded)).not.toBeInTheDocument();
    expect(dataCalls(fetchMock)).toHaveLength(0);
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("keeps the section closed without data_sources:manage and does not call the API", async () => {
    const fetchMock = installFetch({ permissions: ["data_resources:discover"] });
    renderAt("/admin/conexiones");
    expect(await screen.findByRole("heading", { name: messages.forbiddenTitle })).toBeInTheDocument();
    expect(screen.queryByLabelText(messages.password)).not.toBeInTheDocument();
    expect(dataCalls(fetchMock)).toHaveLength(0);
  });

  it("lists connections and pages without rendering a stored credential", async () => {
    const fetchMock = installFetch({
      dataSource: (url) => {
        if (url.includes("offset=20")) {
          return jsonResponse({
            items: [sourceBody({ id: 8, name: "hidrografia" })],
            limit: 20,
            offset: 20,
            total: 25,
          });
        }
        return jsonResponse({
          items: [sourceBody()],
          limit: 20,
          offset: 0,
          total: 25,
        });
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/conexiones");
    expect(await screen.findByRole("rowheader", { name: "catastro" })).toBeInTheDocument();
    expect(screen.getByText("10.1.1.8:5432")).toBeInTheDocument();
    expect(screen.getByText(messages.statusInactive)).toBeInTheDocument();
    expect(screen.getByText("1–20 de 25")).toBeInTheDocument();
    const listed = requireInit(dataCalls(fetchMock)[0]);
    expect(String(dataCalls(fetchMock)[0]?.[0])).toContain("/api/v1/data-sources?limit=20&offset=0");
    expect(listed.credentials).toBe("include");
    expect(new Headers(listed.headers).get("Authorization")).toBeNull();
    expect(new Headers(listed.headers).get("X-CSRF-Token")).toBeNull();
    await user.click(screen.getByRole("button", { name: messages.nextPage }));
    expect(await screen.findByRole("rowheader", { name: "hidrografia" })).toBeInTheDocument();
    expect(String(dataCalls(fetchMock).at(-1)?.[0])).toContain("offset=20");
  });

  it("blocks an incomplete or non-literal registration before calling the API", async () => {
    const fetchMock = installFetch({
      dataSource: () => jsonResponse({ items: [], limit: 20, offset: 0, total: 0 }),
    });
    const user = userEvent.setup();
    renderAt("/admin/conexiones/nueva");
    await user.click(await screen.findByRole("button", { name: messages.registerConnection }));
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.nameRequired);
    expect(dataCalls(fetchMock)).toHaveLength(0);
    await user.type(screen.getByLabelText(messages.name), "con espacio");
    await user.click(screen.getByRole("button", { name: messages.registerConnection }));
    expect(screen.getByRole("alert")).toHaveTextContent(messages.nameWhitespace);
    await user.clear(screen.getByLabelText(messages.name));
    await user.type(screen.getByLabelText(messages.name), "catastro");
    await user.type(screen.getByLabelText(messages.host), "db.example.com");
    await user.type(screen.getByLabelText(messages.databaseName), "geo");
    await user.type(screen.getByLabelText(messages.username), "lector");
    await user.type(screen.getByLabelText(messages.password), "clave-nueva");
    await user.click(screen.getByRole("button", { name: messages.registerConnection }));
    expect(screen.getByRole("alert")).toHaveTextContent(messages.hostMustBeIp);
    expect(dataCalls(fetchMock)).toHaveLength(0);
  });

  it("registers a connection and shows the stored reference without the credential", async () => {
    const fetchMock = installFetch({
      dataSource: (url, init) => {
        if (init?.method === "POST" && url.endsWith("/api/v1/data-sources")) {
          return jsonResponse(sourceBody(), 201);
        }
        return jsonResponse(sourceBody());
      },
    });
    renderAt("/admin/conexiones/nueva");
    await screen.findByRole("button", { name: messages.registerConnection });
    const user = await fillCreateForm();
    await user.click(screen.getByRole("button", { name: messages.registerConnection }));
    expect(await screen.findByText("local:source-7")).toBeInTheDocument();
    expect(screen.getByText(messages.connectionCreated)).toBeInTheDocument();
    expect(screen.getByText(messages.statusInactive)).toBeInTheDocument();
    const post = dataCalls(fetchMock).find(
      (call) => (call[1] as RequestInit | undefined)?.method === "POST",
    );
    expect(requestBody(requireInit(post))).toEqual({
      name: "catastro",
      host: "10.1.1.8",
      port: 5432,
      database_name: "geo",
      username: "lector",
      password: "clave-nueva",
    });
    const headers = new Headers(requireInit(post).headers);
    expect(headers.get("X-CSRF-Token")).toBe("csrf-test-value");
    expect(headers.get("Authorization")).toBeNull();
    expect(requireInit(post).credentials).toBe("include");
    for (const input of document.querySelectorAll("input")) {
      expect(input.value).not.toContain("clave-nueva");
      expect(input.value).not.toContain("stored-secret");
    }
  });

  it("shows the destination rejection returned by the API", async () => {
    installFetch({
      dataSource: (_url, init) => {
        if (init?.method === "POST") {
          return errorBody(
            "destination_not_allowed",
            "The database destination is not allowed.",
            422,
          );
        }
        return jsonResponse(sourceBody());
      },
    });
    renderAt("/admin/conexiones/nueva");
    await screen.findByRole("button", { name: messages.registerConnection });
    const user = await fillCreateForm();
    await user.click(screen.getByRole("button", { name: messages.registerConnection }));
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.destinationNotAllowed);
    expect(screen.getByRole("alert")).not.toHaveTextContent("destination is not allowed");
    expect(screen.getByLabelText(messages.password)).toHaveValue("clave-nueva");
  });

  it("verifies connectivity and then activates and deactivates with confirmation", async () => {
    let active = false;
    const fetchMock = installFetch({
      dataSource: (url, init) => {
        const method = init?.method ?? "GET";
        if (url.endsWith("/verify") && method === "POST") {
          return jsonResponse({
            reachable: true,
            server_version: "PostgreSQL 16.1",
            postgis_available: true,
          });
        }
        if (url.endsWith("/status") && method === "PATCH") {
          active = (requestBody(init) as { is_active: boolean }).is_active;
          return jsonResponse(sourceBody({ is_active: active, updated_at: "2026-12-10T13:00:00Z" }));
        }
        return jsonResponse(sourceBody({ is_active: active }));
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/conexiones/7");
    await user.click(await screen.findByRole("button", { name: messages.verifyConnection }));
    expect(await screen.findByRole("status")).toHaveTextContent(messages.connectionVerified);
    expect(screen.getByText("PostgreSQL 16.1")).toBeInTheDocument();
    expect(screen.getByText(messages.postgisAvailable)).toBeInTheDocument();
    expect(screen.getByText(messages.statusInactive)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.activate }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.activate }));
    expect(await screen.findByText(messages.statusActive)).toBeInTheDocument();
    const activation = dataCalls(fetchMock).find((call) => String(call[0]).endsWith("/status"));
    expect(requestBody(requireInit(activation))).toEqual({ is_active: true });
    expect(new Headers(requireInit(activation).headers).get("X-CSRF-Token")).toBe("csrf-test-value");
    await user.click(screen.getByRole("button", { name: messages.deactivate }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.deactivate }));
    expect(await screen.findByText(messages.statusInactive)).toBeInTheDocument();
  });

  it("shows a connectivity failure without treating it as a session failure", async () => {
    installFetch({
      dataSource: (url) => {
        if (url.endsWith("/verify")) {
          return errorBody("connectivity_failed", "The database could not be reached.", 422);
        }
        return jsonResponse(sourceBody());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/conexiones/7");
    await user.click(await screen.findByRole("button", { name: messages.verifyConnection }));
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.connectivityFailed);
    expect(screen.queryByRole("heading", { name: messages.loginTitle })).not.toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("patches only the metadata that changed", async () => {
    const fetchMock = installFetch({
      dataSource: (url, init) => {
        if (init?.method === "PATCH" && !url.endsWith("/status")) {
          return jsonResponse(
            sourceBody({ name: "catastro-2", updated_at: "2026-12-10T14:00:00Z" }),
          );
        }
        return jsonResponse(sourceBody());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/conexiones/7");
    const name = await screen.findByLabelText(messages.name);
    await user.clear(name);
    await user.type(name, "catastro-2");
    await user.click(screen.getByRole("button", { name: messages.saveChanges }));
    expect(await screen.findByText(messages.connectionSaved)).toBeInTheDocument();
    const patch = dataCalls(fetchMock).find(
      (call) => (call[1] as RequestInit | undefined)?.method === "PATCH",
    );
    expect(requestBody(requireInit(patch))).toEqual({ name: "catastro-2" });
  });

  it("replaces a credential and clears the field after the response", async () => {
    const fetchMock = installFetch({
      dataSource: (url) => {
        if (url.endsWith("/credential")) {
          return jsonResponse(sourceBody({ is_active: false, updated_at: "2026-12-10T15:00:00Z" }));
        }
        return jsonResponse(sourceBody());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/conexiones/7");
    const field = await screen.findByLabelText(messages.password);
    await user.type(field, "clave-nueva");
    await user.click(screen.getByRole("button", { name: messages.replaceCredential }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.replace }),
    );
    expect(await screen.findByText(messages.connectionDeactivated)).toBeInTheDocument();
    expect(screen.getByLabelText(messages.password)).toHaveValue("");
    const post = dataCalls(fetchMock).find((call) => String(call[0]).endsWith("/credential"));
    expect(requestBody(requireInit(post))).toEqual({ password: "clave-nueva" });
    expect(new Headers(requireInit(post).headers).get("X-CSRF-Token")).toBe("csrf-test-value");
  });

  it("deletes a connection after confirmation", async () => {
    const fetchMock = installFetch({
      dataSource: (url, init) => {
        if (init?.method === "DELETE") {
          return emptyResponse(204);
        }
        if (url.includes("?")) {
          return jsonResponse({ items: [], limit: 20, offset: 0, total: 0 });
        }
        return jsonResponse(sourceBody());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/conexiones/7");
    await user.click(await screen.findByRole("button", { name: messages.deleteConnection }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.delete }),
    );
    expect(await screen.findByText(messages.connectionDeleted)).toBeInTheDocument();
    expect(await screen.findByText(messages.connectionsEmpty)).toBeInTheDocument();
    const deleted = dataCalls(fetchMock).find(
      (call) => (call[1] as RequestInit | undefined)?.method === "DELETE",
    );
    expect(String(deleted?.[0])).toContain("/api/v1/data-sources/7");
    expect(new Headers(requireInit(deleted).headers).get("X-CSRF-Token")).toBe("csrf-test-value");
  });

  it("keeps a connection that still has registered resources", async () => {
    installFetch({
      dataSource: (_url, init) => {
        if (init?.method === "DELETE") {
          return errorBody("source_in_use", "The data source has registered resources.", 409);
        }
        return jsonResponse(sourceBody());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/conexiones/7");
    await user.click(await screen.findByRole("button", { name: messages.deleteConnection }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.delete }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.sourceInUse);
    expect(screen.getByRole("heading", { name: "catastro" })).toBeInTheDocument();
  });

  it("reports 403 and 401 from the connection API without calling the identity provider", async () => {
    const forbidden = installFetch({
      dataSource: () => errorBody("forbidden", "Permission denied.", 403),
    });
    const view = renderAt("/admin/conexiones");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.forbiddenAction);
    expect(screen.getByRole("alert")).not.toHaveTextContent("Permission denied");
    expect(navigateTo).not.toHaveBeenCalled();
    view.unmount();

    installFetch({
      dataSource: () => errorBody("unauthenticated", "Authentication is required.", 401),
    });
    renderAt("/admin/conexiones");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(messages.sessionEnded);
    expect(navigateTo).not.toHaveBeenCalled();
    expect(dataCalls(forbidden).length).toBeGreaterThan(0);
  });

  it("reports a network failure and retries the list", async () => {
    let attempts = 0;
    installFetch({
      dataSource: () => {
        attempts += 1;
        if (attempts === 1) {
          throw new TypeError("Failed to fetch");
        }
        return jsonResponse({ items: [], limit: 20, offset: 0, total: 0 });
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/conexiones");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.networkError);
    await user.click(screen.getByRole("button", { name: messages.retry }));
    expect(await screen.findByText(messages.connectionsEmpty)).toBeInTheDocument();
    expect(attempts).toBe(2);
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("leaves the previous connection address as an unknown page", async () => {
    installFetch({ anonymous: true });
    renderAt("/conexiones");
    expect(screen.getByRole("heading", { name: messages.notFoundTitle })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: messages.connectionsTitle })).not.toBeInTheDocument();
  });
});

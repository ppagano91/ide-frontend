import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "../../app/router/index.tsx";
import { messages } from "../../i18n/messages.ts";
import { ThemeProvider } from "../../preferences/ThemeProvider.tsx";
import { AuthProvider } from "../auth/AuthProvider.tsx";

const issuer = "http://localhost:8081/keycloak/realms/ide";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function errorBody(code: string, status: number): Response {
  return jsonResponse({ error: { code, message: "failed", request_id: "req-geo" } }, status);
}

function accessBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    web_url: "http://127.0.0.1:8080/geoserver/web/",
    ogc_api_status: "AVAILABLE",
    api_url: "http://127.0.0.1:8080/geoserver/ogc/features/v1",
    documentation_url: "http://127.0.0.1:8080/geoserver/ogc/features/v1/openapi?f=text/html",
    openapi_url: "http://127.0.0.1:8080/geoserver/ogc/features/v1/openapi?f=application/json",
    ...overrides,
  };
}

function instanceBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 3,
    name: "principal",
    base_url: "http://127.0.0.1:8080/geoserver",
    username: "admin",
    is_active: false,
    availability_status: "UNKNOWN",
    last_checked_at: null,
    created_at: "2026-12-20T12:00:00Z",
    updated_at: "2026-12-20T12:00:00Z",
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
    expires_at: "2026-12-20T03:00:00Z",
  });
}

function installFetch(options: {
  permissions?: readonly string[];
  geoserver?: (url: string, init?: RequestInit) => Response | Promise<Response>;
}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/session")) {
      return sessionResponse(options.permissions ?? ["geoserver:manage"]);
    }
    if (url.endsWith("/api/v1/auth/me")) {
      return jsonResponse({
        subject: "user-1",
        issuer,
        permissions: options.permissions ?? ["geoserver:manage"],
      });
    }
    if (url.includes("/api/v1/geoserver/instances")) {
      if (!options.geoserver) {
        throw new Error(`unexpected ${url}`);
      }
      return options.geoserver(url, init);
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

function geoCalls(fetchMock: ReturnType<typeof installFetch>) {
  return fetchMock.mock.calls.filter((call) => String(call[0]).includes("/api/v1/geoserver/instances"));
}

describe("geoserver administration", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-theme");
  });

  afterEach(() => {
    const rendered = document.body.textContent ?? "";
    expect(rendered).not.toContain("stored-secret");
    expect(rendered).not.toContain("local:hidden");
    expect(rendered).not.toContain("csrf-test-value");
    document.documentElement.removeAttribute("data-theme");
  });

  it("keeps the section closed without geoserver:manage", async () => {
    const fetchMock = installFetch({ permissions: ["datasets:manage"] });
    renderAt("/admin/geoserver");
    expect(await screen.findByRole("heading", { name: messages.forbiddenTitle })).toBeInTheDocument();
    expect(geoCalls(fetchMock)).toHaveLength(0);
  });

  it("lists instances and hides credentials in both themes", async () => {
    document.documentElement.setAttribute("data-theme", "dark");
    installFetch({
      geoserver: () =>
        jsonResponse({
          items: [instanceBody()],
          limit: 20,
          offset: 0,
          total: 1,
        }),
    });
    renderAt("/admin/geoserver");
    expect(await screen.findByRole("rowheader", { name: "principal" })).toBeInTheDocument();
    expect(screen.getByText("http://127.0.0.1:8080/geoserver")).toBeInTheDocument();
    expect(screen.getByText(messages.statusInactive)).toBeInTheDocument();
    expect(screen.getByText(messages.availabilityUnknown)).toBeInTheDocument();
    expect(screen.queryByText("stored-secret")).not.toBeInTheDocument();
  });

  it("registers an instance and shows the created toast", async () => {
    const fetchMock = installFetch({
      geoserver: (url, init) => {
        if (init?.method === "POST" && url.endsWith("/api/v1/geoserver/instances")) {
          return jsonResponse(instanceBody(), 201);
        }
        if (url.endsWith("/api/v1/geoserver/instances/3/access")) {
          return jsonResponse(accessBody());
        }
        if (url.endsWith("/api/v1/geoserver/instances/3")) {
          return jsonResponse(instanceBody());
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/geoserver/nueva");
    await user.type(await screen.findByLabelText(messages.name), "principal");
    await user.type(screen.getByLabelText(messages.geoserverUrl), "http://127.0.0.1:8080/geoserver");
    await user.type(screen.getByLabelText(messages.username), "admin");
    await user.type(screen.getByLabelText(messages.password), "clave-nueva");
    await user.click(screen.getByRole("button", { name: messages.registerGeoserver }));
    expect(await screen.findByRole("heading", { name: "principal" })).toBeInTheDocument();
    expect(await screen.findByText(messages.geoserverCreated)).toBeInTheDocument();
    const created = geoCalls(fetchMock).find((call) => {
      const init = call[1];
      return Boolean(init && typeof init === "object" && (init as RequestInit).method === "POST");
    });
    const createdInit = created?.[1];
    if (!createdInit || typeof createdInit !== "object") {
      throw new Error("Missing create request.");
    }
    expect(JSON.parse(String((createdInit as RequestInit).body))).toEqual({
      name: "principal",
      base_url: "http://127.0.0.1:8080/geoserver",
      username: "admin",
      password: "clave-nueva",
    });
    expect(new Headers((createdInit as RequestInit).headers).get("X-CSRF-Token")).toBe(
      "csrf-test-value",
    );
  });

  it("verifies, lists workspaces, and confirms activation", async () => {
    let active = false;
    installFetch({
      geoserver: (url, init) => {
        if (url.endsWith("/access")) {
          return jsonResponse(accessBody());
        }
        if (url.endsWith("/verify") && init?.method === "POST") {
          return jsonResponse({ reachable: true, authenticated: true, version: "2.25.2" });
        }
        if (url.endsWith("/workspaces")) {
          return jsonResponse({ items: ["cadastre"] });
        }
        if (url.endsWith("/status") && init?.method === "PATCH") {
          active = true;
          return jsonResponse(instanceBody({ is_active: true, availability_status: "AVAILABLE" }));
        }
        return jsonResponse(
          instanceBody({
            is_active: active,
            availability_status: active ? "AVAILABLE" : "UNKNOWN",
          }),
        );
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/geoserver/3");
    expect(await screen.findByRole("heading", { name: "principal" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.verifyGeoserver }));
    expect((await screen.findAllByText(messages.geoserverVerified)).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: messages.listWorkspaces }));
    expect(await screen.findByText("cadastre")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.activate }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(messages.activateGeoserverBody)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: messages.activate }));
    expect(await screen.findByText(messages.statusActive)).toBeInTheDocument();
  });

  it("shows a verification error toast", async () => {
    installFetch({
      geoserver: (url, init) => {
        if (url.endsWith("/access")) {
          return jsonResponse(accessBody());
        }
        if (url.endsWith("/verify") && init?.method === "POST") {
          return errorBody("authentication_failed", 422);
        }
        return jsonResponse(instanceBody());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/geoserver/3");
    expect(await screen.findByRole("heading", { name: "principal" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.verifyGeoserver }));
    expect(await screen.findByText(new RegExp(messages.geoserverAuthFailed))).toBeInTheDocument();
  });

  it("edits configuration and replaces credentials after confirmation", async () => {
    const fetchMock = installFetch({
      geoserver: (url, init) => {
        if (url.endsWith("/access")) {
          return jsonResponse(accessBody());
        }
        if (init?.method === "PATCH" && url.endsWith("/api/v1/geoserver/instances/3")) {
          return jsonResponse(instanceBody({ name: "catalogo" }));
        }
        if (url.endsWith("/credential") && init?.method === "POST") {
          return jsonResponse(instanceBody({ name: "catalogo" }));
        }
        return jsonResponse(instanceBody());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/geoserver/3");
    const name = await screen.findByLabelText(messages.name);
    await user.clear(name);
    await user.type(name, "catalogo");
    await user.click(screen.getByRole("button", { name: messages.save }));
    expect(await screen.findByText(messages.geoserverSaved)).toBeInTheDocument();
    await user.type(screen.getByLabelText(messages.password), "otra-clave");
    await user.click(screen.getByRole("button", { name: messages.replaceCredential }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: messages.replace }));
    expect(await screen.findByText(messages.geoserverCredentialReplaced)).toBeInTheDocument();
    const replaced = geoCalls(fetchMock).find((call) => String(call[0]).endsWith("/credential"));
    const replacedInit = replaced?.[1];
    if (!replacedInit || typeof replacedInit !== "object") {
      throw new Error("Missing credential request.");
    }
    expect(JSON.parse(String((replacedInit as RequestInit).body))).toEqual({ password: "otra-clave" });
  });

  it("shows verified external access and keeps OpenAPI JSON secondary", async () => {
    installFetch({
      geoserver: (url) => {
        if (url.endsWith("/access")) {
          return jsonResponse(accessBody());
        }
        return jsonResponse(instanceBody());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/geoserver/3");
    expect(await screen.findByRole("heading", { name: messages.geoserverExternalAccess })).toBeInTheDocument();
    expect(screen.getByText(messages.geoserverExternalHint)).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: messages.openGeoserverWeb })).toHaveAttribute(
      "href",
      "http://127.0.0.1:8080/geoserver/web/",
    );
    expect(screen.getByRole("link", { name: messages.openApiDocumentation })).toHaveAttribute(
      "href",
      "http://127.0.0.1:8080/geoserver/ogc/features/v1/openapi?f=text/html",
    );
    expect(screen.queryByRole("link", { name: messages.openOpenApi })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.ogcApiMoreActions }));
    expect(screen.getByRole("link", { name: messages.openOpenApi })).toHaveAttribute(
      "href",
      "http://127.0.0.1:8080/geoserver/ogc/features/v1/openapi?f=application/json",
    );
  });

  it("hides external links that the instance did not verify", async () => {
    installFetch({
      geoserver: (url) => {
        if (url.endsWith("/access")) {
          return jsonResponse(
            accessBody({
              web_url: null,
              ogc_api_status: "UNAVAILABLE",
              api_url: null,
              documentation_url: null,
              openapi_url: null,
            }),
          );
        }
        return jsonResponse(instanceBody());
      },
    });
    renderAt("/admin/geoserver/3");
    expect(await screen.findByText(messages.geoserverAccessEmpty)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.openGeoserverWeb })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.openApiDocumentation })).not.toBeInTheDocument();
  });
});

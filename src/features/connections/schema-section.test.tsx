import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "../../app/router/index.tsx";
import { messages } from "../../i18n/messages.ts";
import { ThemeProvider } from "../../preferences/ThemeProvider.tsx";
import { AuthProvider } from "../auth/AuthProvider.tsx";

const issuer = "http://localhost:8081/keycloak/realms/ide";

function requestOf(call: readonly unknown[]): RequestInit {
  const init = call[1];
  if (typeof init !== "object" || init === null) {
    throw new Error("missing request");
  }
  return init as RequestInit;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function sourceBody(active = true): Record<string, unknown> {
  return {
    id: 7,
    name: "catastro",
    host: "10.1.1.8",
    port: 5432,
    database_name: "geo",
    username: "lector",
    credential_reference: "local:source-7",
    is_active: active,
    created_at: "2026-12-10T12:00:00Z",
    updated_at: "2026-12-10T12:30:00Z",
    password: "stored-secret",
  };
}

function installFetch(options: {
  permissions: readonly string[];
  active?: boolean;
  schemas?: () => Response;
  visible?: () => Response;
  onPut?: (url: string, init?: RequestInit) => Response;
}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/session")) {
      return jsonResponse({
        authenticated: true,
        subject: "user-1",
        issuer,
        permissions: options.permissions,
        csrf_token: "csrf-test-value",
        expires_at: "2026-12-10T03:00:00Z",
      });
    }
    if (url.endsWith("/api/v1/auth/me")) {
      return jsonResponse({ subject: "user-1", issuer, permissions: options.permissions });
    }
    if (url.endsWith("/schemas") || url.includes("/schemas?")) {
      return (options.visible ?? (() => jsonResponse({ items: [], limit: 50, offset: 0, total: 0 })))();
    }
    if (url.includes("/authorized-schemas")) {
      if (init?.method === "PUT") {
        return options.onPut?.(url, init) ?? jsonResponse({ schema_name: "gis", is_enabled: true });
      }
      return (options.schemas ?? (() => jsonResponse({ items: [] })))();
    }
    if (url.includes("/api/v1/data-sources/7")) {
      return jsonResponse(sourceBody(options.active ?? true));
    }
    throw new Error(`unexpected ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderDetail() {
  const router = createMemoryRouter(appRoutes, { initialEntries: ["/admin/conexiones/7"] });
  return render(
    <ThemeProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ThemeProvider>,
  );
}

describe("authorized schemas", () => {
  afterEach(() => {
    expect(document.body.textContent ?? "").not.toContain("stored-secret");
    expect(document.body.textContent ?? "").not.toContain("csrf-test-value");
    expect(localStorage.length).toBe(0);
  });

  it("shows enabled and disabled schemas", async () => {
    installFetch({
      permissions: ["data_sources:manage"],
      schemas: () =>
        jsonResponse({
          items: [
            { schema_name: "gis", is_enabled: true },
            { schema_name: "app", is_enabled: false },
          ],
        }),
    });
    renderDetail();
    expect(await screen.findByRole("rowheader", { name: "gis" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "app" })).toBeInTheDocument();
    expect(screen.getByText(messages.schemaEnabled)).toBeInTheDocument();
    expect(screen.getByText(messages.schemaDisabled)).toBeInTheDocument();
  });

  it("enables a new schema with CSRF and rejects a reserved name locally", async () => {
    const fetchMock = installFetch({
      permissions: ["data_sources:manage", "data_resources:discover"],
      schemas: () => jsonResponse({ items: [] }),
    });
    const user = userEvent.setup();
    renderDetail();
    const field = await screen.findByLabelText(messages.schemaName);
    await user.type(field, "ide_catalog");
    await user.click(screen.getByRole("button", { name: messages.enableSchema }));
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.schemaReserved);
    expect(fetchMock.mock.calls.some((call) => (call[1] as RequestInit | undefined)?.method === "PUT")).toBe(
      false,
    );
    await user.clear(field);
    await user.type(field, "gis");
    await user.click(screen.getByRole("button", { name: messages.enableSchema }));
    const put = await vi.waitFor(() => {
      const call = fetchMock.mock.calls.find((entry) => (entry[1] as RequestInit | undefined)?.method === "PUT");
      expect(call).toBeDefined();
      return call;
    });
    if (!put) {
      throw new Error("missing request");
    }
    const enableRequest = requestOf(put);
    expect(String(put[0])).toContain("/authorized-schemas/gis");
    expect(JSON.parse(String(enableRequest.body))).toEqual({ is_enabled: true });
    expect(new Headers(enableRequest.headers).get("X-CSRF-Token")).toBe("csrf-test-value");
    expect(new Headers(enableRequest.headers).get("Authorization")).toBeNull();
  });

  it("disables a schema after confirmation", async () => {
    const fetchMock = installFetch({
      permissions: ["data_sources:manage"],
      schemas: () => jsonResponse({ items: [{ schema_name: "gis", is_enabled: true }] }),
    });
    const user = userEvent.setup();
    renderDetail();
    await user.click(await screen.findByRole("button", { name: messages.disableSchema }));
    const dialog = screen.getByRole("alertdialog", { name: messages.disableSchemaTitle });
    expect(dialog).toHaveTextContent(messages.disableSchemaBody);
    await user.click(within(dialog).getByRole("button", { name: messages.disableSchema }));
    const put = await vi.waitFor(() => {
      const call = fetchMock.mock.calls.find((entry) => (entry[1] as RequestInit | undefined)?.method === "PUT");
      expect(call).toBeDefined();
      return call;
    });
    if (!put) {
      throw new Error("missing request");
    }
    expect(JSON.parse(String(requestOf(put).body))).toEqual({ is_enabled: false });
  });

  it("does not query the source when the connection is inactive", async () => {
    const fetchMock = installFetch({
      permissions: ["data_sources:manage", "data_resources:discover"],
      active: false,
    });
    renderDetail();
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.sourceInactive);
    expect(
      fetchMock.mock.calls.some((call) => String(call[0]).includes("/data-sources/7/schemas")),
    ).toBe(false);
  });

  it("shows an empty authorization list", async () => {
    installFetch({ permissions: ["data_sources:manage"] });
    renderDetail();
    expect(await screen.findByText(messages.schemasEmpty)).toBeInTheDocument();
  });

  it("explains that visible schemas need the discovery permission", async () => {
    const fetchMock = installFetch({ permissions: ["data_sources:manage"] });
    renderDetail();
    expect(await screen.findByText(messages.discoverPermission)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes("/data-sources/7/schemas"))).toBe(false);
  });

  it("lists schemas visible to the role when discovery is allowed", async () => {
    const fetchMock = installFetch({
      permissions: ["data_sources:manage", "data_resources:discover"],
      visible: () => jsonResponse({ items: ["gis"], limit: 50, offset: 0, total: 1 }),
    });
    renderDetail();
    expect(await screen.findByText("gis")).toBeInTheDocument();
    const heading = screen.getByRole("heading", { name: messages.visibleSchemas });
    const section = heading.closest("section");
    if (!section) {
      throw new Error("Missing visible schemas section.");
    }
    expect(within(section).getByRole("button", { name: messages.refresh })).toBeInTheDocument();
    expect(within(section).getByRole("list")).toHaveTextContent("gis");
    expect(within(section).getByRole("link", { name: messages.discoverResources })).toBeInTheDocument();
    expect(screen.queryByText(messages.visibleSchemasHint)).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes("/data-sources/7/schemas?"))).toBe(true);
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes("/data-resources"))).toBe(false);
  });
});

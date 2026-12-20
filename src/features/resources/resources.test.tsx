import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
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

function errorBody(code: string, message: string, status: number): Response {
  return jsonResponse({ error: { code, message, request_id: "req-resource" } }, status);
}

function source(active = true, id = 7, name = "catastro"): Record<string, unknown> {
  return {
    id,
    name,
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

function detail(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_name: "gis",
    object_name: "parcelas",
    object_type: "TABLE",
    columns: [
      { name: "id", data_type: "integer", nullable: false, ordinal: 1 },
      { name: "geom", data_type: "geometry(Point,4326)", nullable: true, ordinal: 2 },
    ],
    primary_key: { name: "parcelas_pkey", columns: ["id"] },
    foreign_keys: [
      {
        name: "parcelas_barrio_fkey",
        columns: ["barrio_id"],
        referenced_schema: "gis",
        referenced_table: "barrios",
        referenced_columns: ["id"],
      },
    ],
    geometries: [
      { name: "geom", storage: "geometry", geometry_type: "Point", srid: 4326, dimensions: 2 },
    ],
    password: "stored-secret",
    ...overrides,
  };
}

function installFetch(options: {
  permissions: readonly string[];
  anonymous?: boolean;
  handler?: (url: string, init?: RequestInit) => Response;
}) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/api/v1/auth/session")) {
      if (options.anonymous) {
        return jsonResponse({ authenticated: false });
      }
      return jsonResponse({
        authenticated: true,
        subject: "user-1",
        issuer,
        permissions: options.permissions,
        csrf_token: "csrf-test-value",
        expires_at: "2026-12-10T03:00:00Z",
        access_token: "secret-access-token",
      });
    }
    if (url.endsWith("/api/v1/auth/me")) {
      return jsonResponse({ subject: "user-1", issuer, permissions: options.permissions });
    }
    if (!options.handler) {
      throw new Error(`unexpected ${url}`);
    }
    return options.handler(url, init);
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

function calls(fetchMock: ReturnType<typeof installFetch>) {
  return fetchMock.mock.calls.map((call) => ({
    url: String(call[0]),
    method: (call[1] as RequestInit | undefined)?.method ?? "GET",
  }));
}

describe("resource discovery", () => {
  afterEach(() => {
    const rendered = document.body.textContent ?? "";
    expect(rendered).not.toContain("stored-secret");
    expect(rendered).not.toContain("secret-access-token");
    expect(rendered).not.toContain("csrf-test-value");
    expect(localStorage.length).toBe(0);
  });

  it("asks for the discovery permission before calling the source", async () => {
    const fetchMock = installFetch({ permissions: ["data_resources:manage"] });
    renderAt("/admin/recursos");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.discoverPermission);
    expect(calls(fetchMock).some((call) => call.url.includes("/data-sources"))).toBe(false);
  });

  it("lists consultable resources when the session cannot list sources", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:discover"],
      handler: (url) => {
        if (url.includes("/api/v1/data-resources/queryable?")) {
          return jsonResponse({
            items: [
              {
                id: 15,
                schema_name: "gis",
                object_name: "parcelas",
                object_type: "TABLE",
                source_name: "catastro",
                is_active: true,
                available: true,
              },
            ],
            limit: 100,
            offset: 0,
            total: 1,
          });
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    renderAt("/admin/recursos");
    const queryLink = await screen.findByRole("link", { name: messages.queryRecords });
    expect(queryLink).toHaveAttribute("aria-label", messages.queryRecords);
    expect(queryLink).toHaveClass("icon-button");
    expect(queryLink.querySelector("svg")).not.toBeNull();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.discoverSection })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(messages.connectionLabel)).not.toBeInTheDocument();
    expect(calls(fetchMock).some((call) => call.url.includes("/data-sources"))).toBe(false);
    expect(calls(fetchMock).some((call) => call.url.includes("/api/v1/data-resources?"))).toBe(false);
  });

  it("discovers tables and views and does not register them", async () => {
    const fetchMock = installFetch({
      permissions: ["data_sources:manage", "data_resources:discover"],
      handler: (url) => {
        if (url.includes("/api/v1/data-sources?")) {
          return jsonResponse({ items: [source()], limit: 100, offset: 0, total: 1 });
        }
        if (url.includes("/schemas?")) {
          return jsonResponse({ items: ["gis"], limit: 50, offset: 0, total: 1 });
        }
        if (url.includes("/resources?")) {
          return jsonResponse({
            items: [
              { schema_name: "gis", object_name: "parcelas", object_type: "TABLE" },
              { schema_name: "gis", object_name: "resumen", object_type: "VIEW" },
            ],
            limit: 50,
            offset: 0,
            total: 2,
          });
        }
        return jsonResponse(detail());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos");
    await screen.findByRole("option", { name: "catastro" });
    await user.selectOptions(screen.getByLabelText(messages.connectionLabel), "7");
    await screen.findByRole("option", { name: "gis" });
    await user.selectOptions(screen.getByLabelText(messages.schemaName), "gis");
    expect(await screen.findByRole("rowheader", { name: "parcelas" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "resumen" })).toBeInTheDocument();
    expect(screen.getByText(messages.objectTypeTable)).toBeInTheDocument();
    expect(screen.getByText(messages.objectTypeView)).toBeInTheDocument();
    const row = screen.getByRole("rowheader", { name: "parcelas" }).closest("tr");
    if (!row) {
      throw new Error("Missing relation row.");
    }
    await user.click(within(row).getByRole("button", { name: messages.inspectStructure }));
    expect(await screen.findByRole("heading", { name: messages.structureTitle })).toBeInTheDocument();
    expect(screen.getAllByRole("rowheader", { name: "geom" }).length).toBeGreaterThan(0);
    expect(screen.getByText("geometry(Point,4326)")).toBeInTheDocument();
    expect(screen.getByText("parcelas_pkey: id")).toBeInTheDocument();
    expect(screen.getByText(/barrios/)).toBeInTheDocument();
    expect(screen.getByText("Point")).toBeInTheDocument();
    expect(screen.getByText("4326")).toBeInTheDocument();
    const made = calls(fetchMock);
    expect(made.some((call) => call.url.includes("/api/v1/data-resources"))).toBe(false);
    expect(made.some((call) => call.method !== "GET")).toBe(false);
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("shows a relation without a primary key or geometry", async () => {
    installFetch({
      permissions: ["data_sources:manage", "data_resources:discover"],
      handler: (url) => {
        if (url.includes("/api/v1/data-sources?")) {
          return jsonResponse({ items: [source()], limit: 100, offset: 0, total: 1 });
        }
        if (url.includes("/schemas?")) {
          return jsonResponse({ items: ["app"], limit: 50, offset: 0, total: 1 });
        }
        if (url.includes("/resources?")) {
          return jsonResponse({
            items: [{ schema_name: "app", object_name: "notas", object_type: "VIEW" }],
            limit: 50,
            offset: 0,
            total: 1,
          });
        }
        return jsonResponse(
          detail({
            schema_name: "app",
            object_name: "notas",
            object_type: "VIEW",
            columns: [{ name: "titulo", data_type: "text", nullable: true, ordinal: 1 }],
            primary_key: null,
            foreign_keys: [],
            geometries: [],
          }),
        );
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?source=7&schema=app");
    const row = (await screen.findByRole("rowheader", { name: "notas" })).closest("tr");
    if (!row) {
      throw new Error("Missing relation row.");
    }
    await user.click(within(row).getByRole("button", { name: messages.inspectStructure }));
    expect(await screen.findByText(messages.noPrimaryKey)).toBeInTheDocument();
    expect(screen.getByText(messages.noGeometry)).toBeInTheDocument();
    expect(screen.getByText(messages.noForeignKeys)).toBeInTheDocument();
  });

  it("shows an inactive source and an empty schema list without registering", async () => {
    const fetchMock = installFetch({
      permissions: ["data_sources:manage", "data_resources:discover"],
      handler: (url) => {
        if (url.includes("/api/v1/data-sources?")) {
          return jsonResponse({
            items: [source(false), source(true, 8, "activa")],
            limit: 100,
            offset: 0,
            total: 2,
          });
        }
        if (url.includes("/schemas?")) {
          return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    renderAt("/admin/recursos?source=7");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.sourceInactive);
    expect(calls(fetchMock).some((call) => call.url.includes("/schemas"))).toBe(false);
    const user = userEvent.setup();
    await screen.findByRole("option", { name: "activa" });
    await user.selectOptions(screen.getByLabelText(messages.connectionLabel), "8");
    expect(await screen.findByText(messages.visibleSchemasEmpty)).toBeInTheDocument();
  });

  it("reports 403, 401 and connectivity failures", async () => {
    const forbidden = installFetch({
      permissions: ["data_sources:manage", "data_resources:discover"],
      handler: () => errorBody("forbidden", "Permission denied.", 403),
    });
    const forbiddenView = renderAt("/admin/recursos");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.forbiddenAction);
    expect(screen.getByRole("alert")).not.toHaveTextContent("Permission denied");
    forbiddenView.unmount();

    const connectivity = installFetch({
      permissions: ["data_sources:manage", "data_resources:discover"],
      handler: (url) => {
        if (url.includes("/api/v1/data-sources?")) {
          return jsonResponse({ items: [source()], limit: 100, offset: 0, total: 1 });
        }
        return errorBody("connectivity_failed", "The database could not be reached.", 422);
      },
    });
    const connectivityView = renderAt("/admin/recursos?source=7");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.connectivityFailed);
    expect(screen.queryByRole("heading", { name: messages.loginTitle })).not.toBeInTheDocument();
    expect(calls(connectivity).some((call) => call.method !== "GET")).toBe(false);
    connectivityView.unmount();

    installFetch({
      permissions: ["data_sources:manage", "data_resources:discover"],
      handler: () => errorBody("unauthenticated", "Authentication is required.", 401),
    });
    renderAt("/admin/recursos");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(messages.sessionEnded);
    expect(navigateTo).not.toHaveBeenCalled();
    expect(calls(forbidden).some((call) => call.method !== "GET")).toBe(false);
  });

  it("resets the schema when the connection changes", async () => {
    installFetch({
      permissions: ["data_sources:manage", "data_resources:discover"],
      handler: (url) => {
        if (url.includes("/api/v1/data-sources?")) {
          return jsonResponse({
            items: [source(), source(true, 8, "hidrografia")],
            limit: 100,
            offset: 0,
            total: 2,
          });
        }
        if (url.includes("/data-sources/7/schemas")) {
          return jsonResponse({ items: ["gis"], limit: 50, offset: 0, total: 1 });
        }
        if (url.includes("/data-sources/8/schemas")) {
          return jsonResponse({ items: ["app"], limit: 50, offset: 0, total: 1 });
        }
        if (url.includes("/resources?")) {
          return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos");
    await screen.findByRole("option", { name: "catastro" });
    await user.selectOptions(screen.getByLabelText(messages.connectionLabel), "7");
    await screen.findByRole("option", { name: "gis" });
    await user.selectOptions(screen.getByLabelText(messages.schemaName), "gis");
    expect(screen.getByLabelText(messages.schemaName)).toHaveValue("gis");
    await user.selectOptions(screen.getByLabelText(messages.connectionLabel), "8");
    expect(screen.getByLabelText(messages.schemaName)).toHaveValue("");
    expect(await screen.findByRole("option", { name: "app" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "gis" })).not.toBeInTheDocument();
  });
});

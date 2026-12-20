import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { render, screen } from "@testing-library/react";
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
const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function errorBody(code: string, status: number): Response {
  return jsonResponse({ error: { code, message: "backend detail", request_id: "req-records" } }, status);
}

function source(): Record<string, unknown> {
  return {
    id: 7,
    name: "catastro",
    host: "10.1.1.8",
    port: 5432,
    database_name: "geo",
    username: "lector",
    credential_reference: "local:source-7",
    is_active: true,
    created_at: "2026-12-10T12:00:00Z",
    updated_at: "2026-12-10T12:30:00Z",
  };
}

function resource(active = true, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 15,
    source_id: 7,
    schema_name: "gis",
    object_name: "parcelas",
    object_type: "TABLE",
    display_srid: null,
    is_active: active,
    validation_status: "VALID",
    last_checked_at: null,
    last_verified_at: null,
    created_at: "2026-12-11T12:00:00Z",
    updated_at: "2026-12-11T12:00:00Z",
    ...overrides,
  };
}

function queryable(active = true, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 15,
    schema_name: "gis",
    object_name: "parcelas",
    object_type: "TABLE",
    source_name: "catastro",
    is_active: active,
    available: active,
    ...overrides,
  };
}

function column(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: "nombre",
    data_type: "text",
    ordinal: 2,
    nullable: true,
    default_value: null,
    generated: false,
    identity: null,
    in_primary_key: true,
    in_foreign_key: false,
    geometry: null,
    display_names: { es: "Nombre", en: "Name" },
    display_order: 2,
    is_visible: true,
    is_editable: false,
    is_required: null,
    is_primary_geometry: false,
    structurally_editable: true,
    configured: true,
    ...overrides,
  };
}

function columns(): Record<string, unknown> {
  return {
    resource_id: 15,
    object_type: "TABLE",
    display_srid: null,
    columns: [
      column({ name: "codigo", data_type: "integer", ordinal: 1, display_names: null, display_order: 1, in_primary_key: true }),
      column(),
      column({ name: "activo", data_type: "boolean", ordinal: 3, display_names: { es: "Activo" }, display_order: 3, in_primary_key: false }),
      column({ name: "alta", data_type: "date", ordinal: 4, display_names: { es: "Alta" }, display_order: 4, in_primary_key: false }),
      column({
        name: "creado",
        data_type: "timestamp with time zone",
        ordinal: 5,
        display_names: { es: "Creado" },
        display_order: 5,
        in_primary_key: false,
      }),
      column({ name: "datos", data_type: "jsonb", ordinal: 6, display_names: { es: "Datos" }, display_order: 6, in_primary_key: false }),
      column({
        name: "geom",
        data_type: "geometry",
        ordinal: 7,
        display_names: { es: "Geometría" },
        display_order: 7,
        in_primary_key: false,
        geometry: { name: "geom", storage: "geometry", geometry_type: "POINT", srid: 4326, dimensions: 2 },
        is_primary_geometry: true,
      }),
      column({ name: "secreto", data_type: "text", ordinal: 8, display_names: null, display_order: null, is_visible: false, in_primary_key: false }),
    ],
  };
}

function recordPage(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    items: [
      {
        values: [
          { column: "codigo", value: 10 },
          { column: "nombre", value: null },
          { column: "activo", value: true },
          { column: "alta", value: "2026-12-16" },
          { column: "creado", value: "2026-12-16T15:04:00Z" },
          { column: "datos", value: { zona: "norte" } },
          { column: "geom", value: { srid: 4326, geojson: { type: "Point", coordinates: [1, 2] } } },
        ],
      },
      {
        values: [
          { column: "codigo", value: 11 },
          { column: "nombre", value: "Parque" },
          { column: "activo", value: false },
          { column: "alta", value: "2026-01-02" },
          { column: "creado", value: "2026-01-02T12:00:00Z" },
          { column: "datos", value: null },
          { column: "geom", value: { srid: null, geojson: { type: "Point", coordinates: [3, 4] } } },
        ],
      },
    ],
    columns: [
      { name: "codigo", ordinal: 1, display_order: 1, display_names: null, is_primary_geometry: false, geometry_srid: null },
      { name: "nombre", ordinal: 2, display_order: 2, display_names: { es: "Nombre", en: "Name" }, is_primary_geometry: false, geometry_srid: null },
      { name: "activo", ordinal: 3, display_order: 3, display_names: { es: "Activo" }, is_primary_geometry: false, geometry_srid: null },
      { name: "alta", ordinal: 4, display_order: 4, display_names: { es: "Alta" }, is_primary_geometry: false, geometry_srid: null },
      { name: "creado", ordinal: 5, display_order: 5, display_names: { es: "Creado" }, is_primary_geometry: false, geometry_srid: null },
      { name: "datos", ordinal: 6, display_order: 6, display_names: { es: "Datos" }, is_primary_geometry: false, geometry_srid: null },
      { name: "geom", ordinal: 7, display_order: 7, display_names: { es: "Geometría" }, is_primary_geometry: true, geometry_srid: 4326 },
    ],
    limit: 20,
    offset: 0,
    total: 45,
    pagination_stable: true,
    ...overrides,
  };
}

function installFetch(options: {
  permissions: readonly string[];
  handler: (url: string, init?: RequestInit) => Response;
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
    return options.handler(url, init);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderAt(path: string) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  return {
    router,
    ...render(
      <ThemeProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ThemeProvider>,
    ),
  };
}

function calls(fetchMock: ReturnType<typeof installFetch>) {
  return fetchMock.mock.calls.map((call) => ({
    url: String(call[0]),
    method: (call[1] as RequestInit | undefined)?.method ?? "GET",
  }));
}

const granted = ["data_sources:manage", "data_resources:discover", "data_resources:manage"];

function catalog(url: string, active = true): Response | null {
  if (url.includes("/api/v1/data-sources?")) {
    return jsonResponse({ items: [source()], limit: 100, offset: 0, total: 1 });
  }
  if (url.includes("/records")) {
    return null;
  }
  if (url.includes("/columns")) {
    return jsonResponse(columns());
  }
  if (url.endsWith("/api/v1/data-resources/queryable/15")) {
    return jsonResponse(queryable(active));
  }
  if (url.includes("/api/v1/data-resources/queryable?")) {
    return jsonResponse({ items: [queryable(active)], limit: 100, offset: 0, total: 1 });
  }
  if (url.endsWith("/api/v1/data-resources/15")) {
    return jsonResponse(resource(active));
  }
  if (url.includes("/api/v1/data-resources?")) {
    return jsonResponse({ items: [resource(active)], limit: 50, offset: 0, total: 1 });
  }
  throw new Error(`unexpected ${url}`);
}

describe("record query", () => {
  afterEach(() => {
    const rendered = document.body.textContent ?? "";
    expect(rendered).not.toContain("secret-access-token");
    expect(rendered).not.toContain("csrf-test-value");
    expect(rendered).not.toContain("stored-secret");
    expect(localStorage.length).toBe(0);
  });

  it("selects an active resource, keeps it in the URL and renders the page", async () => {
    const fetchMock = installFetch({
      permissions: granted,
      handler: (url) => catalog(url) ?? jsonResponse(recordPage()),
    });
    const user = userEvent.setup();
    const view = renderAt("/admin/registros");
    expect(await screen.findByRole("option", { name: "gis.parcelas · catastro" })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(messages.connectionLabel), "catastro");
    expect(view.router.state.location.search).toContain("source=7");
    await user.selectOptions(screen.getByLabelText(messages.chooseResource), "gis.parcelas · catastro");
    expect(view.router.state.location.search).toContain("resource=15");
    expect(await screen.findByRole("columnheader", { name: "Nombre" })).toBeInTheDocument();
    const headers = screen.getAllByRole("columnheader").map((header) => header.textContent);
    expect(headers[0]).toBe("codigo");
    expect(headers[1]).toContain("Nombre");
    expect(screen.queryByRole("columnheader", { name: "Name" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "secreto" })).not.toBeInTheDocument();
    expect(screen.getAllByText(messages.nullValue).length).toBeGreaterThan(0);
    expect(screen.getByText(messages.yes)).toBeInTheDocument();
    expect(screen.getByText(messages.no)).toBeInTheDocument();
    expect(screen.getByText("16/12/2026")).toBeInTheDocument();
    expect(screen.getByText("02/01/2026")).toBeInTheDocument();
    expect(screen.getAllByRole("cell", { name: /2026/ }).length).toBeGreaterThan(0);
    expect(screen.queryByText("2026-12-16T15:04:00Z")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: messages.viewJson }).length).toBeGreaterThan(0);
    expect(screen.getByText("SRID 4326")).toBeInTheDocument();
    expect(screen.getByText(messages.sridUnknown)).toBeInTheDocument();
    expect(screen.queryByText(/EPSG:4326/)).not.toBeInTheDocument();
    expect(calls(fetchMock).every((call) => call.method === "GET")).toBe(true);
  });

  it("opens the query from a registered resource", async () => {
    installFetch({
      permissions: granted,
      handler: (url) => catalog(url) ?? jsonResponse(recordPage({ total: 1, pagination_stable: true })),
    });
    const user = userEvent.setup();
    const view = renderAt("/admin/recursos?section=registered&resource=15");
    const queryLink = await screen.findByRole("link", { name: messages.queryRecords });
    expect(queryLink).toHaveAttribute("aria-label", messages.queryRecords);
    expect(queryLink).toHaveClass("icon-button");
    await user.click(queryLink);
    expect(view.router.state.location.pathname).toBe("/admin/registros");
    expect(view.router.state.location.search).toContain("resource=15");
    expect(await screen.findByRole("columnheader", { name: "codigo" })).toBeInTheDocument();
  });

  it("does not query an inactive resource", async () => {
    const fetchMock = installFetch({
      permissions: granted,
      handler: (url) => {
        const listed = catalog(url, false);
        if (listed) {
          return listed;
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    renderAt("/admin/registros?resource=15");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.resourceInactiveQuery);
    expect(screen.getByText("gis.parcelas")).toBeInTheDocument();
    expect(calls(fetchMock).some((call) => call.url.includes("/records"))).toBe(false);
  });

  it("pages, sorts and warns when the order can tie", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:discover", "data_resources:manage"],
      handler: (url) => {
        if (url.includes("/records")) {
          const parsed = new URL(url);
          const offset = Number(parsed.searchParams.get("offset") ?? "0");
          const limit = Number(parsed.searchParams.get("limit") ?? "20");
          const stable = parsed.searchParams.get("sort_by") !== "secreto";
          return jsonResponse(
            recordPage({
              offset,
              limit,
              total: 45,
              pagination_stable: stable,
              items: stable ? recordPage().items : [],
            }),
          );
        }
        if (url.includes("/columns")) {
          return jsonResponse(columns());
        }
        if (url.endsWith("/api/v1/data-resources/queryable/15")) {
          return jsonResponse(queryable());
        }
        if (url.includes("/api/v1/data-resources/queryable?")) {
          return jsonResponse({ items: [queryable()], limit: 100, offset: 0, total: 1 });
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/registros?resource=15");
    expect(await screen.findByText(/1.20 de 45/)).toBeInTheDocument();
    expect(screen.getByText(/Página 1 de 3/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.nextPage }));
    expect(await screen.findByText(/21.40 de 45/)).toBeInTheDocument();
    expect(calls(fetchMock).some((call) => call.url.includes("offset=20"))).toBe(true);
    await user.selectOptions(screen.getByLabelText(messages.recordPageSize), "50");
    expect(await screen.findByText(/1.45 de 45/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(messages.sortColumn), "nombre");
    await user.selectOptions(screen.getByLabelText(messages.sortOrderLabel), "desc");
    const ordered = calls(fetchMock).filter((call) => call.url.includes("sort_by=nombre"));
    expect(ordered.some((call) => call.url.includes("sort_order=desc"))).toBe(true);
    await user.selectOptions(screen.getByLabelText(messages.sortOrderLabel), "asc");
    expect(calls(fetchMock).some((call) => call.url.includes("sort_by=nombre") && call.url.includes("sort_order=asc"))).toBe(true);
    await user.selectOptions(screen.getByLabelText(messages.sortColumn), "secreto");
    expect(await screen.findByText(messages.paginationUnstable)).toBeInTheDocument();
  });

  it("asks for a sort column when the relation has no unique key", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:discover"],
      handler: (url) => {
        if (url.includes("/records")) {
          const parsed = new URL(url);
          if (!parsed.searchParams.get("sort_by")) {
            return errorBody("unstable_order", 422);
          }
          return jsonResponse(recordPage({ pagination_stable: false, total: 2 }));
        }
        if (url.includes("/columns")) {
          return jsonResponse({
            ...columns(),
            columns: [column({ name: "titulo", data_type: "text", display_names: { es: "Título" }, in_primary_key: false })],
          });
        }
        if (url.endsWith("/api/v1/data-resources/queryable/15")) {
          return jsonResponse(queryable());
        }
        if (url.includes("/api/v1/data-resources/queryable?")) {
          return jsonResponse({ items: [queryable()], limit: 100, offset: 0, total: 1 });
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/registros?resource=15");
    expect(await screen.findByText(messages.unstableOrder)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText(messages.unstableOrder)).not.toHaveTextContent("req-records");
    await user.selectOptions(screen.getByLabelText(messages.sortColumn), "titulo");
    expect(await screen.findByText(messages.paginationUnstable)).toBeInTheDocument();
    expect(calls(fetchMock).some((call) => call.url.includes("sort_by=titulo"))).toBe(true);
    expect(calls(fetchMock).every((call) => call.method === "GET")).toBe(true);
  });

  it("applies filters together and keeps an incomplete filter off the request", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:discover", "data_resources:manage"],
      handler: (url) => {
        if (url.includes("/records")) {
          const parsed = new URL(url);
          return jsonResponse(recordPage({ offset: Number(parsed.searchParams.get("offset") ?? "0") }));
        }
        return catalog(url) ?? errorBody("not_found", 404);
      },
    });
    const user = userEvent.setup();
    const view = renderAt("/admin/registros?resource=15&offset=40");
    expect(await screen.findByText(/41.45 de 45/)).toBeInTheDocument();
    await user.click(screen.getByText(messages.filtersTitle));
    const [columnField, operatorField, valueField] = [
      screen.getByLabelText(messages.filterColumn),
      screen.getByLabelText(messages.filterOperator),
      screen.getByLabelText(messages.filterValue),
    ];
    await user.selectOptions(columnField, "nombre");
    await user.selectOptions(operatorField, "contains");
    await user.click(screen.getByRole("button", { name: messages.applyFilters }));
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.filterValueRequired);
    expect(calls(fetchMock).filter((call) => call.url.includes("/records")).every((call) => !call.url.includes("filters="))).toBe(true);
    await user.type(valueField, "Parque");
    await user.click(screen.getByRole("button", { name: messages.addFilter }));
    const rows = screen.getAllByLabelText(messages.filterColumn);
    const second = rows[1];
    if (!second) {
      throw new Error("Missing second filter.");
    }
    await user.selectOptions(second, "codigo");
    const values = screen.getAllByLabelText(messages.filterValue);
    const secondValue = values[1];
    if (!secondValue) {
      throw new Error("Missing second value.");
    }
    await user.type(secondValue, "10");
    await user.click(screen.getByRole("button", { name: messages.applyFilters }));
    const filtered = calls(fetchMock).find((call) => call.url.includes("filters="));
    if (!filtered) {
      throw new Error("Missing filtered request.");
    }
    const parsed = new URL(filtered.url);
    expect(JSON.parse(parsed.searchParams.get("filters") ?? "[]")).toEqual([
      { column: "nombre", operator: "contains", value: "Parque" },
      { column: "codigo", operator: "eq", value: 10 },
    ]);
    expect(parsed.searchParams.get("offset")).toBe("0");
    expect(view.router.state.location.search).not.toContain("offset=");
  });

  it("shows omitted geometry and reports query errors without leaving the page", async () => {
    const fetchMock = installFetch({
      permissions: granted,
      handler: (url) => {
        if (url.includes("/records")) {
          return jsonResponse(
            recordPage({
              total: 1,
              items: [
                {
                  values: [
                    { column: "geom", value: { srid: 3857, geojson: null, omitted: "too_large" } },
                  ],
                },
              ],
              columns: [
                {
                  name: "geom",
                  ordinal: 7,
                  display_order: 1,
                  display_names: { es: "Geometría" },
                  is_primary_geometry: true,
                  geometry_srid: 3857,
                },
              ],
            }),
          );
        }
        return catalog(url) ?? errorBody("not_found", 404);
      },
    });
    renderAt("/admin/registros?resource=15");
    expect(await screen.findByText(messages.geometryOmitted)).toBeInTheDocument();
    expect(screen.getByText("SRID 3857")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.viewGeoJson })).not.toBeInTheDocument();
    expect(calls(fetchMock).every((call) => call.method === "GET")).toBe(true);
  });

  it("reports 401, 403, 404 and connectivity without starting a login redirect", async () => {
    installFetch({
      permissions: ["data_resources:discover"],
      handler: (url) => {
        if (url.endsWith("/api/v1/data-resources/queryable/15")) {
          return jsonResponse(queryable());
        }
        if (url.includes("/api/v1/data-resources/queryable?")) {
          return jsonResponse({ items: [queryable()], limit: 100, offset: 0, total: 1 });
        }
        if (url.includes("/records") || url.includes("/columns")) {
          return errorBody("forbidden", 403);
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    const forbiddenView = renderAt("/admin/registros?resource=15");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.forbiddenAction);
    expect(screen.getByRole("heading", { name: messages.recordsTitle })).toBeInTheDocument();
    expect(navigateTo).not.toHaveBeenCalled();
    forbiddenView.unmount();

    const missing = installFetch({
      permissions: ["data_resources:discover", "data_resources:manage"],
      handler: (url) => {
        if (url.endsWith("/api/v1/data-resources/queryable/15")) {
          return errorBody("not_found", 404);
        }
        if (url.includes("/api/v1/data-resources/queryable?")) {
          return jsonResponse({ items: [], limit: 100, offset: 0, total: 0 });
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    const missingView = renderAt("/admin/registros?resource=15");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.resourceMissing);
    expect(calls(missing).some((call) => call.url.includes("/records"))).toBe(false);
    missingView.unmount();

    installFetch({
      permissions: ["data_resources:discover", "data_resources:manage"],
      handler: (url) => {
        if (url.includes("/records")) {
          return errorBody("connectivity_failed", 422);
        }
        return catalog(url) ?? errorBody("not_found", 404);
      },
    });
    const offline = renderAt("/admin/registros?resource=15");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.connectivityFailed);
    expect(screen.queryByRole("heading", { name: messages.loginTitle })).not.toBeInTheDocument();
    offline.unmount();

    installFetch({
      permissions: ["data_resources:discover"],
      handler: () => errorBody("unauthenticated", 401),
    });
    renderAt("/admin/registros?resource=15");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(messages.sessionEnded);
    expect(navigateTo).not.toHaveBeenCalled();
  });

  it("lets a viewer select a resource and change it", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:discover"],
      handler: (url) => {
        if (url.includes("/records")) {
          return jsonResponse(recordPage({ total: 1 }));
        }
        if (url.includes("/columns")) {
          return jsonResponse(columns());
        }
        if (url.endsWith("/api/v1/data-resources/queryable/15")) {
          return jsonResponse(queryable());
        }
        if (url.endsWith("/api/v1/data-resources/queryable/16")) {
          return jsonResponse(queryable(true, { id: 16, object_name: "manzanas" }));
        }
        if (url.includes("/api/v1/data-resources/queryable?")) {
          return jsonResponse({
            items: [queryable(), queryable(true, { id: 16, object_name: "manzanas" })],
            limit: 100,
            offset: 0,
            total: 2,
          });
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    const user = userEvent.setup();
    const view = renderAt("/admin/registros?resource=15");
    expect(await screen.findByRole("heading", { name: "gis.parcelas" })).toBeInTheDocument();
    expect(screen.getByLabelText(messages.chooseResource)).toHaveValue("15");
    expect(screen.getByRole("option", { name: "gis.parcelas · catastro" })).toBeInTheDocument();
    expect(screen.queryByLabelText(messages.connectionLabel)).not.toBeInTheDocument();
    expect(calls(fetchMock).some((call) => call.url.includes("/api/v1/data-sources"))).toBe(false);
    expect(calls(fetchMock).some((call) => call.url.includes("/api/v1/data-resources?"))).toBe(false);
    await user.selectOptions(screen.getByLabelText(messages.chooseResource), "gis.manzanas · catastro");
    expect(view.router.state.location.search).toContain("resource=16");
    expect(await screen.findByRole("heading", { name: "gis.manzanas" })).toBeInTheDocument();
  });

  it("keeps record styles on the shared theme tokens", () => {
    const stylesheet = readFileSync(join(root, "src/styles/global.css"), "utf8");
    expect(stylesheet).toContain('[data-theme="dark"]');
    expect(stylesheet).toContain(".record-table");
    expect(stylesheet).toContain(".cell-null");
    expect(stylesheet).toContain("var(--muted)");
    expect(stylesheet).toContain(".record-json");
  });
});

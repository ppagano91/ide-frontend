import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "../../app/router/index.tsx";
import { messages } from "../../i18n/messages.ts";
import { ThemeProvider } from "../../preferences/ThemeProvider.tsx";
import { AuthProvider } from "../auth/AuthProvider.tsx";

const issuer = "http://localhost:8081/keycloak/realms/ide";
const SECRET = "datastore-secret-value";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function errorBody(code: string, status: number): Response {
  return jsonResponse({ error: { code, message: "error", request_id: "req-publication" } }, status);
}

function dataset(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 9,
    resource_id: 4,
    code: "manzanas_caba",
    name: "Manzanas de CABA",
    description: null,
    status: "ACTIVE",
    visibility: "PUBLIC",
    created_at: "2026-12-20T12:00:00Z",
    updated_at: "2026-12-20T12:00:00Z",
    resource: {
      id: 4,
      source_id: 1,
      schema_name: "catastro",
      object_name: "ct_manzanas",
      object_type: "TABLE",
      is_active: true,
      validation_status: "VALID",
      source_is_active: true,
    },
    ...overrides,
  };
}

function services(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const wms = "http://203.0.113.20:8080/geoserver/ide/wms?service=WMS&request=GetCapabilities";
  const wfs = "http://203.0.113.20:8080/geoserver/ide/wfs?service=WFS&request=GetCapabilities";
  return {
    qualified_name: "ide:manzanas_caba",
    wms_url: wms,
    wfs_url: wfs,
    wms_available: true,
    wfs_available: true,
    items: [
      {
        service: "WMS",
        status: "AVAILABLE",
        capabilities_url: wms,
        api_url: null,
        collection_url: null,
        openapi_url: null,
        documentation_url: null,
      },
      {
        service: "WFS",
        status: "AVAILABLE",
        capabilities_url: wfs,
        api_url: null,
        collection_url: null,
        openapi_url: null,
        documentation_url: null,
      },
      {
        service: "WMTS",
        status: "LAYER_NOT_ANNOUNCED",
        capabilities_url:
          "http://203.0.113.20:8080/geoserver/gwc/service/wmts?SERVICE=WMTS&REQUEST=GetCapabilities",
        api_url: null,
        collection_url: null,
        openapi_url: null,
        documentation_url: null,
      },
      {
        service: "OGC_API_FEATURES",
        status: "AVAILABLE",
        capabilities_url: null,
        api_url: "http://203.0.113.20:8080/geoserver/ogc/features/v1",
        collection_url:
          "http://203.0.113.20:8080/geoserver/ogc/features/v1/collections/ide:manzanas_caba?f=text/html",
        openapi_url: "http://203.0.113.20:8080/geoserver/ogc/features/v1/openapi?f=application/json",
        documentation_url: "http://203.0.113.20:8080/geoserver/ogc/features/v1/openapi?f=text/html",
      },
    ],
    ...overrides,
  };
}

function publication(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 5,
    dataset_id: 9,
    geoserver_id: 2,
    workspace_name: "ide",
    datastore_name: "ds_1",
    layer_name: "manzanas_caba",
    feature_type_name: "manzanas_caba",
    native_name: "ct_manzanas",
    geometry_column: "geom",
    geometry_type: "MULTIPOLYGON",
    native_srid: 97433,
    datastore_host: "203.0.113.10",
    datastore_port: 5432,
    datastore_database: "geo",
    datastore_schema: "catastro",
    datastore_username: "geoserver_reader",
    datastore_managed: true,
    layer_managed: true,
    is_active: true,
    validation_status: "VALID",
    last_checked_at: "2026-12-20T12:10:00Z",
    last_verified_at: "2026-12-20T12:10:00Z",
    last_error_code: null,
    created_at: "2026-12-20T12:10:00Z",
    updated_at: "2026-12-20T12:10:00Z",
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
        expires_at: "2026-12-20T20:00:00Z",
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
  return render(
    <ThemeProvider>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ThemeProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  expect(document.body.textContent ?? "").not.toContain(SECRET);
});

describe("dataset publication", () => {
  it("hides publication actions without publications:manage", async () => {
    const fetchMock = installFetch({
      permissions: ["datasets:manage"],
      handler: (url) => {
        if (url.includes("/api/v1/datasets/resources")) {
          return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
        }
        if (url.endsWith("/api/v1/datasets/9")) {
          return jsonResponse(dataset());
        }
        throw new Error(url);
      },
    });
    renderAt("/admin/datasets/9");
    expect(await screen.findByRole("heading", { name: "Manzanas de CABA" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: messages.publicationTitle })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes("/api/v1/publications"))).toBe(
      false,
    );
  });

  it("publishes an eligible dataset and shows WMS and WFS links", async () => {
    document.documentElement.setAttribute("data-theme", "dark");
    let published = false;
    const fetchMock = installFetch({
      permissions: ["datasets:manage", "publications:manage"],
      handler: (url, init) => {
        if (url.includes("/api/v1/datasets/resources")) {
          return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
        }
        if (url.endsWith("/api/v1/datasets/9")) {
          return jsonResponse(dataset());
        }
        if (url.includes("/api/v1/publications?dataset_id=9")) {
          return jsonResponse({
            items: published ? [publication()] : [],
            limit: 50,
            offset: 0,
            total: published ? 1 : 0,
          });
        }
        if (url.endsWith("/api/v1/publications/targets")) {
          return jsonResponse({
            items: [{ id: 2, name: "principal", base_url: "http://203.0.113.20:8080/geoserver" }],
          });
        }
        if (url.endsWith("/api/v1/publications/targets/2/workspaces")) {
          return jsonResponse({ items: ["ide"] });
        }
        if (url.endsWith("/api/v1/publications") && init?.method === "POST") {
          published = true;
          return jsonResponse(publication(), 201);
        }
        if (url.endsWith("/api/v1/publications/5/services")) {
          return jsonResponse(services());
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/datasets/9");
    expect(await screen.findByRole("heading", { name: messages.publicationTitle })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.publishNewLayer }));
    expect(await screen.findByLabelText(messages.publicationInstance)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(messages.publicationInstance), "2");
    expect(await screen.findByRole("option", { name: "ide" })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(messages.publicationWorkspace), "ide");
    await user.type(screen.getByLabelText(messages.publicationHost), "203.0.113.10");
    await user.type(screen.getByLabelText(messages.publicationDatabase), "geo");
    await user.type(screen.getByLabelText(messages.publicationUser), "geoserver_reader");
    await user.type(screen.getByLabelText(messages.publicationPassword), SECRET);
    await user.click(screen.getByRole("button", { name: messages.publishDataset }));
    const dialog = screen.getByRole("alertdialog", { name: messages.publicationConfirmTitle });
    await user.click(within(dialog).getByRole("button", { name: messages.publishDataset }));
    expect(await screen.findByText(messages.publicationPublished)).toBeInTheDocument();
    const wms = "http://203.0.113.20:8080/geoserver/ide/wms?service=WMS&request=GetCapabilities";
    const wfs = "http://203.0.113.20:8080/geoserver/ide/wfs?service=WFS&request=GetCapabilities";
    expect(screen.getByRole("heading", { name: messages.publicationGeoservices })).toBeInTheDocument();
    expect(screen.getByText(messages.publicationWms)).toBeInTheDocument();
    expect(screen.getByText(messages.publicationWfs)).toBeInTheDocument();
    expect(screen.getByText(messages.publicationCreated)).toBeInTheDocument();
    expect(screen.getByText(messages.publicationWmts)).toBeInTheDocument();
    expect(screen.getByText(messages.ogcLayerMissing)).toBeInTheDocument();
    expect(screen.getByText(messages.publicationOgcApi)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.openWmsCapabilities })).toHaveAttribute("href", wms);
    expect(screen.getByRole("link", { name: messages.openWfsCapabilities })).toHaveAttribute("href", wfs);
    expect(screen.getByRole("link", { name: messages.openWmtsCapabilities })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.openApiDocumentation })).toHaveAttribute(
      "href",
      "http://203.0.113.20:8080/geoserver/ogc/features/v1/openapi?f=text/html",
    );
    expect(screen.getByRole("link", { name: messages.openCollection })).toHaveAttribute(
      "href",
      "http://203.0.113.20:8080/geoserver/ogc/features/v1/collections/ide:manzanas_caba?f=text/html",
    );
    expect(screen.queryByRole("link", { name: messages.openOpenApi })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.ogcApiMoreActions }));
    expect(screen.getByRole("link", { name: messages.openOgcApi })).toHaveAttribute(
      "href",
      "http://203.0.113.20:8080/geoserver/ogc/features/v1",
    );
    expect(screen.getByRole("link", { name: messages.openOpenApi })).toHaveAttribute(
      "href",
      "http://203.0.113.20:8080/geoserver/ogc/features/v1/openapi?f=application/json",
    );
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    await user.click(screen.getByRole("button", { name: messages.copyWms }));
    expect(writeText).toHaveBeenCalledWith(wms);
    expect(await screen.findByText(messages.urlCopied)).toBeInTheDocument();
    await user.hover(screen.getByRole("button", { name: messages.copyWfs }));
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent(messages.copyWfs);
    const created = fetchMock.mock.calls.find(
      (call) =>
        String(call[0]).endsWith("/api/v1/publications") &&
        (call[1] as RequestInit | undefined)?.method === "POST",
    );
    if (!created) {
      throw new Error("missing publication");
    }
    expect(JSON.parse(String((created[1] as RequestInit).body))).toMatchObject({
      dataset_id: 9,
      geoserver_id: 2,
      workspace_name: "ide",
      datastore_schema: "catastro",
      datastore_password: SECRET,
    });
    expect(new Headers((created[1] as RequestInit).headers).get("X-CSRF-Token")).toBe("csrf-test-value");
    document.documentElement.removeAttribute("data-theme");
  });

  it("shows a publication error and keeps private datasets closed", async () => {
    installFetch({
      permissions: ["datasets:manage", "publications:manage"],
      handler: (url) => {
        if (url.includes("/api/v1/datasets/resources")) {
          return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
        }
        if (url.endsWith("/api/v1/datasets/9")) {
          return jsonResponse(dataset({ visibility: "PRIVATE" }));
        }
        if (url.includes("/api/v1/publications?dataset_id=9")) {
          return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
        }
        throw new Error(url);
      },
    });
    const closed = renderAt("/admin/datasets/9");
    expect(await screen.findByText(messages.publicationEligible)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.publishNewLayer })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.linkExistingLayer })).not.toBeInTheDocument();
    closed.unmount();

    installFetch({
      permissions: ["datasets:manage", "publications:manage"],
      handler: (url, init) => {
        if (url.includes("/api/v1/datasets/resources")) {
          return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
        }
        if (url.endsWith("/api/v1/datasets/9")) {
          return jsonResponse(dataset());
        }
        if (url.includes("/api/v1/publications?dataset_id=9")) {
          return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
        }
        if (url.endsWith("/api/v1/publications/targets")) {
          return jsonResponse({
            items: [{ id: 2, name: "principal", base_url: "http://203.0.113.20:8080/geoserver" }],
          });
        }
        if (url.endsWith("/api/v1/publications/targets/2/workspaces")) {
          return jsonResponse({ items: ["ide"] });
        }
        if (url.endsWith("/api/v1/publications") && init?.method === "POST") {
          return errorBody("srid_invalid", 422);
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/datasets/9");
    await user.click(await screen.findByRole("button", { name: messages.publishNewLayer }));
    await user.selectOptions(await screen.findByLabelText(messages.publicationInstance), "2");
    await screen.findByRole("option", { name: "ide" });
    await user.selectOptions(screen.getByLabelText(messages.publicationWorkspace), "ide");
    await user.type(screen.getByLabelText(messages.publicationHost), "203.0.113.10");
    await user.type(screen.getByLabelText(messages.publicationDatabase), "geo");
    await user.type(screen.getByLabelText(messages.publicationUser), "geoserver_reader");
    await user.type(screen.getByLabelText(messages.publicationPassword), SECRET);
    await user.click(screen.getByRole("button", { name: messages.publishDataset }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.publishDataset }),
    );
    expect(await screen.findByText(new RegExp(messages.publicationSridInvalid))).toBeInTheDocument();
  });

  it("links an existing layer after showing the inspected summary", async () => {
    let linked = false;
    const fetchMock = installFetch({
      permissions: ["datasets:manage", "publications:manage"],
      handler: (url, init) => {
        if (url.includes("/api/v1/datasets/resources")) {
          return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
        }
        if (url.endsWith("/api/v1/datasets/9")) {
          return jsonResponse(dataset());
        }
        if (url.includes("/api/v1/publications?dataset_id=9")) {
          return jsonResponse({
            items: linked
              ? [publication({ datastore_name: "externo", layer_name: "manzanas_ext", layer_managed: false, datastore_managed: false })]
              : [],
            limit: 50,
            offset: 0,
            total: linked ? 1 : 0,
          });
        }
        if (url.endsWith("/api/v1/publications/targets")) {
          return jsonResponse({
            items: [{ id: 2, name: "principal", base_url: "http://203.0.113.20:8080/geoserver" }],
          });
        }
        if (url.endsWith("/api/v1/publications/targets/2/workspaces")) {
          return jsonResponse({ items: ["ide"] });
        }
        if (url.includes("/api/v1/publications/targets/2/layers?workspace=ide")) {
          return jsonResponse({
            items: [{ workspace_name: "ide", datastore_name: "externo", layer_name: "manzanas_ext" }],
          });
        }
        if (url.includes("/api/v1/publications/targets/2/layers/ide/externo/manzanas_ext")) {
          return jsonResponse({
            workspace_name: "ide",
            datastore_name: "externo",
            layer_name: "manzanas_ext",
            native_name: "ct_manzanas",
            srid: 97433,
            database_name: "geo",
            schema_name: "catastro",
            dbtype: "postgis",
          });
        }
        if (url.endsWith("/api/v1/publications/link") && init?.method === "POST") {
          linked = true;
          return jsonResponse(
            publication({
              datastore_name: "externo",
              layer_name: "manzanas_ext",
              feature_type_name: "manzanas_ext",
              layer_managed: false,
              datastore_managed: false,
            }),
            201,
          );
        }
        if (url.endsWith("/api/v1/publications/5/services")) {
          return jsonResponse(services({ qualified_name: "ide:manzanas_ext" }));
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/datasets/9");
    await user.click(await screen.findByRole("button", { name: messages.linkExistingLayer }));
    await user.selectOptions(await screen.findByLabelText(messages.publicationInstance), "2");
    await screen.findByRole("option", { name: "ide" });
    await user.selectOptions(screen.getByLabelText(messages.publicationWorkspace), "ide");
    await screen.findByRole("option", { name: "manzanas_ext · externo" });
    await user.selectOptions(screen.getByLabelText(messages.publicationLayer), "externo::manzanas_ext");
    expect(await screen.findByText("externo")).toBeInTheDocument();
    expect(screen.getAllByText("catastro.ct_manzanas").length).toBeGreaterThan(1);
    expect(screen.getByText("97433")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.linkExistingLayer }));
    const dialog = screen.getByRole("alertdialog", { name: messages.publicationLinkConfirmTitle });
    await user.click(within(dialog).getByRole("button", { name: messages.linkExistingLayer }));
    expect(await screen.findByText(messages.publicationLinkedNotice)).toBeInTheDocument();
    expect(screen.getByText(messages.publicationLinked)).toBeInTheDocument();
    expect(screen.getByText("ide:manzanas_ext")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.openWmsCapabilities })).toBeInTheDocument();
    const created = fetchMock.mock.calls.find(
      (call) =>
        String(call[0]).endsWith("/api/v1/publications/link") &&
        (call[1] as RequestInit | undefined)?.method === "POST",
    );
    if (!created) {
      throw new Error("missing link");
    }
    expect(JSON.parse(String((created[1] as RequestInit).body))).toEqual({
      dataset_id: 9,
      geoserver_id: 2,
      workspace_name: "ide",
      datastore_name: "externo",
      layer_name: "manzanas_ext",
    });
    expect(new Headers((created[1] as RequestInit).headers).get("X-CSRF-Token")).toBe("csrf-test-value");
  });

  it("lists publications, verifies them and unpublishes an IDE layer", async () => {
    let published = true;
    const fetchMock = installFetch({
      permissions: ["publications:manage", "geoserver:manage", "datasets:manage"],
      handler: (url, init) => {
        if (url.includes("/api/v1/geoserver/instances")) {
          return jsonResponse({
            items: [
              {
                id: 2,
                name: "principal",
                base_url: "http://203.0.113.20:8080/geoserver",
                username: "admin",
                is_active: true,
                availability_status: "AVAILABLE",
                last_checked_at: null,
                created_at: "2026-12-20T12:00:00Z",
                updated_at: "2026-12-20T12:00:00Z",
              },
            ],
            limit: 100,
            offset: 0,
            total: 1,
          });
        }
        if (url.includes("/api/v1/publications?") && (init?.method ?? "GET") === "GET") {
          const filtered = url.includes("q=subte");
          return jsonResponse({
            items: published && !filtered
              ? [publication({ dataset_code: "manzanas_caba", dataset_name: "Manzanas de CABA", geoserver_name: "principal" })]
              : [],
            limit: 50,
            offset: 0,
            total: published && !filtered ? 1 : 0,
          });
        }
        if (url.endsWith("/api/v1/publications/5/verify") && init?.method === "POST") {
          return jsonResponse(publication({ dataset_code: "manzanas_caba", geoserver_name: "principal" }));
        }
        if (url.endsWith("/api/v1/publications/5/unpublish") && init?.method === "POST") {
          published = false;
          return new Response(null, { status: 204 });
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/publicaciones");
    expect(await screen.findByRole("heading", { name: messages.publicationsTitle })).toBeInTheDocument();
    expect(await screen.findByText("ide:manzanas_caba")).toBeInTheDocument();
    expect(screen.getByText(messages.publicationCreated)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.unlinkLayer })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.verifyPublication }));
    expect(await screen.findByText(messages.publicationVerified)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.unpublishLayer }));
    const dialog = screen.getByRole("alertdialog", { name: messages.unpublishLayerTitle });
    await user.click(within(dialog).getByRole("button", { name: messages.unpublishLayer }));
    expect(await screen.findByText(messages.publicationUnpublished)).toBeInTheDocument();
    expect(await screen.findByText(messages.publicationsEmpty)).toBeInTheDocument();
    await user.type(screen.getByLabelText(messages.publicationSearch), "subte");
    await user.click(screen.getByRole("button", { name: messages.applyFilters }));
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes("q=subte"))).toBe(true);
    const removed = fetchMock.mock.calls.find(
      (call) =>
        String(call[0]).endsWith("/api/v1/publications/5/unpublish") &&
        (call[1] as RequestInit | undefined)?.method === "POST",
    );
    if (!removed) {
      throw new Error("missing unpublish");
    }
    expect(new Headers((removed[1] as RequestInit).headers).get("X-CSRF-Token")).toBe("csrf-test-value");
  });

  it("unlinks a linked layer and hides the page without permission", async () => {
    let linked = true;
    installFetch({
      permissions: ["publications:manage"],
      handler: (url, init) => {
        if (url.includes("/api/v1/publications?")) {
          return jsonResponse({
            items: linked
              ? [
                  publication({
                    dataset_code: "subte",
                    geoserver_name: "principal",
                    layer_name: "vc_subte_red",
                    layer_managed: false,
                    datastore_managed: false,
                  }),
                ]
              : [],
            limit: 50,
            offset: 0,
            total: linked ? 1 : 0,
          });
        }
        if (url.endsWith("/api/v1/publications/5") && init?.method === "DELETE") {
          linked = false;
          return new Response(null, { status: 204 });
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const user = userEvent.setup();
    const listed = renderAt("/admin/publicaciones");
    expect(await screen.findByText("ide:vc_subte_red")).toBeInTheDocument();
    expect(screen.getByText(messages.publicationLinked)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.unpublishLayer })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.unlinkLayer }));
    await user.click(
      within(screen.getByRole("alertdialog", { name: messages.unlinkLayerTitle })).getByRole("button", {
        name: messages.unlinkLayer,
      }),
    );
    expect(await screen.findByText(messages.publicationUnlinked)).toBeInTheDocument();
    listed.unmount();

    installFetch({
      permissions: ["datasets:manage"],
      handler: (url) => {
        throw new Error(url);
      },
    });
    renderAt("/admin/publicaciones");
    expect(await screen.findByRole("heading", { name: messages.forbiddenTitle })).toBeInTheDocument();
  });

  it("shows unavailable OGC services without invented documentation links", async () => {
    document.documentElement.setAttribute("data-theme", "dark");
    installFetch({
      permissions: ["datasets:manage", "publications:manage"],
      handler: (url) => {
        if (url.includes("/api/v1/datasets/resources")) {
          return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
        }
        if (url.endsWith("/api/v1/datasets/9")) {
          return jsonResponse(dataset());
        }
        if (url.includes("/api/v1/publications?dataset_id=9")) {
          return jsonResponse({ items: [publication()], limit: 50, offset: 0, total: 1 });
        }
        if (url.endsWith("/api/v1/publications/5/services")) {
          return jsonResponse(
            services({
              items: [
                {
                  service: "WMS",
                  status: "UNAUTHORIZED",
                  capabilities_url:
                    "http://203.0.113.20:8080/geoserver/ide/wms?service=WMS&request=GetCapabilities",
                  api_url: null,
                  collection_url: null,
                  openapi_url: null,
                  documentation_url: null,
                },
                {
                  service: "OGC_API_FEATURES",
                  status: "UNAVAILABLE",
                  capabilities_url: null,
                  api_url: null,
                  collection_url: null,
                  openapi_url: null,
                  documentation_url: null,
                },
              ],
            }),
          );
        }
        throw new Error(url);
      },
    });
    renderAt("/admin/datasets/9");
    expect(await screen.findByText(messages.ogcUnauthorized)).toBeInTheDocument();
    expect(screen.getByText(messages.ogcUnavailable)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.openOpenApi })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.openCollection })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.openApiDocumentation })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.ogcApiMoreActions })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.openWmsCapabilities })).toBeInTheDocument();
    document.documentElement.removeAttribute("data-theme");
  });
});

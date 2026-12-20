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
          return jsonResponse({ items: published ? [publication()] : [] });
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
          return jsonResponse({
            qualified_name: "ide:manzanas_caba",
            wms_url: "http://203.0.113.20:8080/geoserver/ide/wms?service=WMS&request=GetCapabilities",
            wfs_url: "http://203.0.113.20:8080/geoserver/ide/wfs?service=WFS&request=GetCapabilities",
            wms_available: true,
            wfs_available: true,
          });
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
    expect(screen.getByRole("link", { name: messages.openWms })).toHaveAttribute("href", wms);
    expect(screen.getByRole("link", { name: messages.openWfs })).toHaveAttribute("href", wfs);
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
          return jsonResponse({ items: [] });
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
          return jsonResponse({ items: [] });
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
          return jsonResponse({
            qualified_name: "ide:manzanas_ext",
            wms_url: "http://203.0.113.20:8080/geoserver/ide/wms?service=WMS&request=GetCapabilities",
            wfs_url: "http://203.0.113.20:8080/geoserver/ide/wfs?service=WFS&request=GetCapabilities",
            wms_available: true,
            wfs_available: true,
          });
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
    expect(screen.getByRole("link", { name: messages.openWms })).toBeInTheDocument();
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
});

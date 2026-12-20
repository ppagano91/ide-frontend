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
  return jsonResponse({ error: { code, message, request_id: "req-catalog" } }, status);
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
    password: "stored-secret",
  };
}

function registered(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 15,
    source_id: 7,
    schema_name: "gis",
    object_name: "parcelas",
    object_type: "TABLE",
    display_srid: null,
    is_active: false,
    validation_status: "VALID",
    last_checked_at: "2026-12-11T12:00:00Z",
    last_verified_at: "2026-12-11T12:00:00Z",
    created_at: "2026-12-11T12:00:00Z",
    updated_at: "2026-12-11T12:00:00Z",
    password: "stored-secret",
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
    in_primary_key: false,
    in_foreign_key: false,
    geometry: null,
    display_names: { es: "Nombre", en: "Name" },
    display_order: 1,
    is_visible: true,
    is_editable: false,
    is_required: null,
    is_primary_geometry: false,
    structurally_editable: true,
    configured: true,
    password: "stored-secret",
    ...overrides,
  };
}

function geomColumn(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return column({
    name: "geom",
    data_type: "geometry(Point,4326)",
    ordinal: 3,
    geometry: { name: "geom", storage: "geometry", geometry_type: "Point", srid: 4326, dimensions: 2 },
    display_names: null,
    display_order: null,
    ...overrides,
  });
}

function columnPage(columns: unknown[], displaySrid: number | null = null): Record<string, unknown> {
  return { resource_id: 15, object_type: "TABLE", display_srid: displaySrid, columns };
}

function installFetch(options: {
  permissions: readonly string[];
  handler?: (url: string, init?: RequestInit) => Response;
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
    body: (call[1] as RequestInit | undefined)?.body,
    headers: (call[1] as RequestInit | undefined)?.headers,
  }));
}

function requestOf(call: { body: BodyInit | null | undefined; headers: HeadersInit | undefined }) {
  return { body: call.body, headers: call.headers };
}

const both = ["data_sources:manage", "data_resources:discover", "data_resources:manage"];

describe("resource catalog", () => {
  afterEach(() => {
    const rendered = document.body.textContent ?? "";
    expect(rendered).not.toContain("stored-secret");
    expect(rendered).not.toContain("secret-access-token");
    expect(rendered).not.toContain("csrf-test-value");
    expect(localStorage.length).toBe(0);
  });

  it("distinguishes a discovered relation from a registered one", async () => {
    const fetchMock = installFetch({
      permissions: both,
      handler: (url) => {
        if (url.includes("/api/v1/data-sources?")) {
          return jsonResponse({ items: [source()], limit: 100, offset: 0, total: 1 });
        }
        if (url.includes("/schemas?")) {
          return jsonResponse({ items: ["gis"], limit: 50, offset: 0, total: 1 });
        }
        if (url.includes("/data-sources/") && url.includes("/resources?")) {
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
        if (url.includes("/api/v1/data-resources?")) {
          return jsonResponse({ items: [registered()], limit: 50, offset: 0, total: 1 });
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    renderAt("/admin/recursos?source=7&schema=gis");
    expect(await screen.findByText(messages.alreadyRegistered, undefined, { timeout: 4000 })).toBeInTheDocument();
    const registeredRow = screen.getByRole("rowheader", { name: "parcelas" }).closest("tr");
    const discoveredRow = screen.getByRole("rowheader", { name: "resumen" }).closest("tr");
    if (!registeredRow || !discoveredRow) {
      throw new Error("Missing relation rows.");
    }
    expect(within(registeredRow).getByText(messages.alreadyRegistered)).toBeInTheDocument();
    expect(within(discoveredRow).getByText(messages.notRegistered)).toBeInTheDocument();
    expect(within(discoveredRow).getByRole("button", { name: messages.registerResource })).toBeInTheDocument();
    expect(calls(fetchMock).some((call) => call.method !== "GET")).toBe(false);
  });

  it("registers one relation explicitly and leaves it inactive", async () => {
    const fetchMock = installFetch({
      permissions: both,
      handler: (url, init) => {
        const method = init?.method ?? "GET";
        if (url.includes("/api/v1/data-sources?")) {
          return jsonResponse({ items: [source()], limit: 100, offset: 0, total: 1 });
        }
        if (url.includes("/schemas?")) {
          return jsonResponse({ items: ["gis"], limit: 50, offset: 0, total: 1 });
        }
        if (url.includes("/data-sources/") && url.includes("/resources?")) {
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
        if (url.includes("/columns")) {
          return jsonResponse(columnPage([column()]));
        }
        if (url.includes("/api/v1/data-resources?") || method === "GET") {
          return jsonResponse(
            url.includes("/api/v1/data-resources?")
              ? { items: [], limit: 50, offset: 0, total: 0 }
              : registered(),
          );
        }
        if (method === "POST") {
          return jsonResponse(registered(), 201);
        }
        throw new Error(`unexpected ${method} ${url}`);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?source=7&schema=gis");
    const header = await screen.findByRole("rowheader", { name: "parcelas" });
    const row = header.closest("tr");
    if (!row) {
      throw new Error("Missing relation row.");
    }
    await user.click(await within(row).findByRole("button", { name: messages.registerResource }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.register }));
    expect(await screen.findByText(messages.registeredNotice)).toBeInTheDocument();
    expect(await screen.findByText(messages.resourceInactiveState)).toBeInTheDocument();
    const posts = calls(fetchMock).filter((call) => call.method === "POST");
    expect(posts).toHaveLength(1);
    const post = posts[0];
    if (!post) {
      throw new Error("Missing registration.");
    }
    const request = requestOf(post);
    expect(post.url.endsWith("/api/v1/data-resources")).toBe(true);
    expect(JSON.parse(String(request.body))).toEqual({
      source_id: 7,
      schema_name: "gis",
      object_name: "parcelas",
    });
    expect(new Headers(request.headers).get("X-CSRF-Token")).toBe("csrf-test-value");
    expect(new Headers(request.headers).get("Authorization")).toBeNull();
    expect(calls(fetchMock).some((call) => call.url.includes("/records"))).toBe(false);
  });

  it("cancels registration without calling the catalog", async () => {
    const fetchMock = installFetch({
      permissions: both,
      handler: (url, init) => {
        const method = init?.method ?? "GET";
        if (url.includes("/api/v1/data-sources?")) {
          return jsonResponse({ items: [source()], limit: 100, offset: 0, total: 1 });
        }
        if (url.includes("/schemas?")) {
          return jsonResponse({ items: ["gis"], limit: 50, offset: 0, total: 1 });
        }
        if (url.includes("/resources?")) {
          return jsonResponse({
            items: [{ schema_name: "gis", object_name: "parcelas", object_type: "TABLE" }],
            limit: 50,
            offset: 0,
            total: 1,
          });
        }
        if (method !== "GET") {
          throw new Error(`unexpected ${method}`);
        }
        return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?source=7&schema=gis");
    const row = (await screen.findByRole("rowheader", { name: "parcelas" })).closest("tr");
    if (!row) {
      throw new Error("Missing relation row.");
    }
    await user.click(within(row).getByRole("button", { name: messages.registerResource }));
    const dialog = screen.getByRole("alertdialog", { name: messages.registerTitle });
    expect(dialog).toHaveTextContent(messages.registerBody);
    expect(within(dialog).getByRole("button", { name: messages.register })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.cancel }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(calls(fetchMock).some((call) => call.method !== "GET")).toBe(false);
  });

  it("shows a duplicate registration without retrying it", async () => {
    const fetchMock = installFetch({
      permissions: both,
      handler: (url, init) => {
        const method = init?.method ?? "GET";
        if (url.includes("/api/v1/data-sources?")) {
          return jsonResponse({ items: [source()], limit: 100, offset: 0, total: 1 });
        }
        if (url.includes("/schemas?")) {
          return jsonResponse({ items: ["gis"], limit: 50, offset: 0, total: 1 });
        }
        if (url.includes("/data-sources/") && url.includes("/resources?")) {
          return jsonResponse({
            items: [{ schema_name: "gis", object_name: "parcelas", object_type: "TABLE" }],
            limit: 50,
            offset: 0,
            total: 1,
          });
        }
        if (method === "POST") {
          return errorBody("resource_conflict", "The relation is already registered.", 409);
        }
        return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?source=7&schema=gis");
    const header = await screen.findByRole("rowheader", { name: "parcelas" });
    const row = header.closest("tr");
    if (!row) {
      throw new Error("Missing relation row.");
    }
    await user.click(await within(row).findByRole("button", { name: messages.registerResource }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.register }));
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.resourceConflict);
    expect(screen.getByRole("alert")).not.toHaveTextContent("already registered");
    expect(calls(fetchMock).filter((call) => call.method === "POST")).toHaveLength(1);
  });

  it("lists a registered resource and opens its detail", async () => {
    installFetch({
      permissions: ["data_resources:manage"],
      handler: (url) => {
        if (url.includes("/api/v1/data-resources?")) {
          return jsonResponse({ items: [registered()], limit: 50, offset: 0, total: 1 });
        }
        if (url.includes("/columns")) {
          throw new Error(`unexpected columns ${url}`);
        }
        return jsonResponse(registered());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?section=registered");
    expect(await screen.findByRole("rowheader", { name: "parcelas" })).toBeInTheDocument();
    expect(screen.getByText("gis")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getByText(messages.objectTypeTable)).toBeInTheDocument();
    expect(screen.getByText(messages.resourceInactiveState)).toBeInTheDocument();
    expect(screen.getByText(messages.validationValid)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.viewRegistered }));
    expect(await screen.findByRole("heading", { name: "parcelas" })).toBeInTheDocument();
    expect(screen.getByText(messages.resourceDetailTitle)).toBeInTheDocument();
    expect(screen.getByText(messages.columnsNeedDiscover)).toBeInTheDocument();
  });

  it("verifies a resource without activating it", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:manage"],
      handler: (url, init) => {
        const method = init?.method ?? "GET";
        if (method === "POST" && url.includes("/verify")) {
          return jsonResponse(registered({ outcome: "valid" }));
        }
        if (url.includes("/status") || url.includes("/columns")) {
          throw new Error(`unexpected ${method} ${url}`);
        }
        return jsonResponse(registered());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?section=registered&resource=15");
    await user.click(await screen.findByRole("button", { name: messages.verifyResource }));
    expect(await screen.findByRole("status")).toHaveTextContent(messages.outcomeValid);
    expect(screen.getByText(messages.resourceInactiveState)).toBeInTheDocument();
    const made = calls(fetchMock);
    expect(made.some((call) => call.method === "POST" && call.url.includes("/verify"))).toBe(true);
    expect(made.some((call) => call.url.includes("/status"))).toBe(false);
  });

  it("activates and deactivates with confirmation", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:manage"],
      handler: (url, init) => {
        const method = init?.method ?? "GET";
        if (method === "PATCH" && url.includes("/status")) {
          const body = JSON.parse(String(init?.body)) as { is_active: boolean };
          return jsonResponse(registered({ is_active: body.is_active }));
        }
        if (url.includes("/verify") || url.includes("/columns")) {
          throw new Error(`unexpected ${method} ${url}`);
        }
        return jsonResponse(registered());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?section=registered&resource=15");
    expect(screen.queryByRole("button", { name: messages.deactivateResource })).not.toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: messages.activateResource }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.activate }));
    expect(await screen.findByText(messages.resourceActivatedNotice)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.deactivateResource }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.deactivate }));
    expect(await screen.findByText(messages.resourceDeactivatedNotice)).toBeInTheDocument();
    const patches = calls(fetchMock).filter((call) => call.method === "PATCH");
    expect(patches.map((call) => JSON.parse(String(call.body)))).toEqual([
      { is_active: true },
      { is_active: false },
    ]);
    expect(calls(fetchMock).some((call) => call.method === "POST")).toBe(false);
  });

  it("patches one property of an inactive resource and removes a translation", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:manage", "data_resources:discover"],
      handler: (url, init) => {
        const method = init?.method ?? "GET";
        if (method === "PATCH" && url.includes("/config")) {
          const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
          return jsonResponse(column({ ...body, is_visible: body.is_visible ?? true }));
        }
        if (method === "PUT" || url.includes("/records")) {
          throw new Error(`unexpected ${method} ${url}`);
        }
        if (url.includes("/columns")) {
          return jsonResponse(columnPage([column(), geomColumn()]));
        }
        return jsonResponse(registered());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?section=registered&resource=15");
    expect(await screen.findByText(messages.columnHeader)).toBeInTheDocument();
    expect(screen.getByText(messages.pkHeader)).toBeInTheDocument();
    expect(screen.getByText(messages.orderHeader)).toBeInTheDocument();
    const row = (await screen.findByRole("rowheader", { name: "nombre" })).closest("tr");
    if (!row) {
      throw new Error("Missing column row.");
    }
    await user.click(within(row).getByRole("button", { name: messages.configureColumn }));
    const visibility = screen.getByRole("checkbox", { name: messages.visibility });
    expect(visibility.closest("label")).toHaveClass("check-row");
    expect(screen.queryByText(messages.visibilityHint)).not.toBeInTheDocument();
    await user.hover(visibility.closest("label") ?? visibility);
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent(messages.visibilityHint);
    const removeLabel = screen.getByRole("button", { name: `${messages.removeLabel} en` });
    for (let step = 0; step < 15 && document.activeElement !== removeLabel; step += 1) {
      await user.tab();
    }
    expect(removeLabel).toHaveFocus();
    await user.unhover(visibility.closest("label") ?? visibility);
    await user.hover(removeLabel);
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent(`${messages.removeLabel} en`);
    await user.click(visibility);
    await user.click(screen.getByRole("button", { name: messages.saveColumn }));
    expect(await screen.findByText(messages.columnSaved)).toBeInTheDocument();
    const first = calls(fetchMock).filter((call) => call.method === "PATCH");
    const visible = first[0];
    if (!visible) {
      throw new Error("Missing visibility patch.");
    }
    expect(first).toHaveLength(1);
    expect(JSON.parse(String(visible.body))).toEqual({ is_visible: false });
    expect(new Headers(visible.headers).get("X-CSRF-Token")).toBe("csrf-test-value");
    await user.click(removeLabel);
    expect(screen.queryByRole("button", { name: `${messages.removeLabel} en` })).not.toBeInTheDocument();
    expect(calls(fetchMock).filter((call) => call.method === "PATCH")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: messages.saveColumn }));
    const patches = calls(fetchMock).filter((call) => call.method === "PATCH");
    const labels = patches[1];
    if (!labels) {
      throw new Error("Missing label patch.");
    }
    expect(JSON.parse(String(labels.body))).toEqual({ display_names: { en: null } });
    expect(calls(fetchMock).some((call) => call.method === "PUT")).toBe(false);
  });

  it("keeps an existing language and adds a preferred visible name", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:manage", "data_resources:discover"],
      handler: (url, init) => {
        const method = init?.method ?? "GET";
        if (method === "PATCH" && url.includes("/config")) {
          return jsonResponse(column({ display_names: { pt: "Nome", en: "Name" } }));
        }
        if (url.includes("/columns")) {
          return jsonResponse(columnPage([column({ display_names: { pt: "Nome" } })]));
        }
        return jsonResponse(registered());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?section=registered&resource=15&column=nombre");
    expect(await screen.findByRole("heading", { name: messages.displayNames })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: messages.configuredLabels })).toBeInTheDocument();
    expect(screen.getByText("pt")).toBeInTheDocument();
    expect(screen.getByText("Nome")).toBeInTheDocument();
    const language = screen.getByLabelText(messages.language);
    for (const name of [messages.language, messages.labelText]) {
      const control = screen.getByLabelText(name);
      expect(control.closest("label")).toHaveClass("field");
      expect(control.closest("label")).not.toHaveClass("field-narrow");
    }
    expect(within(language).getByRole("option", { name: "es" })).toBeInTheDocument();
    expect(within(language).getByRole("option", { name: "en" })).toBeInTheDocument();
    await user.selectOptions(language, "en");
    await user.type(screen.getByLabelText(messages.labelText), "Name");
    await user.click(screen.getByRole("button", { name: messages.addLabelAction }));
    expect(screen.getByText("Name")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.saveColumn }));
    expect(await screen.findByText(messages.columnSaved)).toBeInTheDocument();
    const patch = calls(fetchMock).find((call) => call.method === "PATCH");
    if (!patch) {
      throw new Error("Missing label patch.");
    }
    expect(JSON.parse(String(patch.body))).toEqual({ display_names: { en: "Name" } });
  });

  it("updates order, editability, requirement and the primary geometry", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:manage", "data_resources:discover"],
      handler: (url, init) => {
        const method = init?.method ?? "GET";
        if (method === "PATCH") {
          return jsonResponse(column());
        }
        if (url.includes("/columns")) {
          return jsonResponse(columnPage([column(), geomColumn()]));
        }
        return jsonResponse(registered());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?section=registered&resource=15&column=nombre");
    const panel = await screen.findByRole("dialog", { name: "nombre" });
    expect(panel).toHaveTextContent(messages.sourcePosition);
    const order = await screen.findByLabelText(messages.displayOrder);
    expect(messages.saveColumn).toBe("Guardar");
    for (const name of [messages.displayOrder, messages.requiredField]) {
      const control = screen.getByLabelText(name);
      expect(control.closest("label")).toHaveClass("field");
      expect(control.closest("label")).not.toHaveClass("field-narrow");
    }
    expect(order).toHaveAttribute("type", "number");
    expect(order).toHaveAttribute("min", "1");
    expect(order).toHaveAttribute("max", "10000");
    expect(order).toHaveAttribute("step", "1");
    await user.clear(order);
    await user.type(order, "0");
    await user.click(screen.getByRole("button", { name: messages.saveColumn }));
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.displayOrderInvalid);
    expect(calls(fetchMock).some((call) => call.method === "PATCH")).toBe(false);
    await user.clear(order);
    await user.type(order, "4");
    await user.click(screen.getByRole("checkbox", { name: messages.editable }));
    await user.selectOptions(screen.getByLabelText(messages.requiredField), "true");
    await user.click(screen.getByRole("button", { name: messages.saveColumn }));
    expect(await screen.findByText(messages.columnSaved)).toBeInTheDocument();
    const patch = calls(fetchMock).find((call) => call.method === "PATCH");
    if (!patch) {
      throw new Error("Missing column patch.");
    }
    expect(JSON.parse(String(patch.body))).toEqual({
      display_order: 4,
      is_editable: true,
      is_required: true,
    });
    const closePanel = screen.getByRole("button", { name: messages.closePanel });
    await user.hover(closePanel);
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent(messages.closePanel);
    await user.click(closePanel);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const geomRow = (await screen.findByRole("rowheader", { name: "geom" })).closest("tr");
    if (!geomRow) {
      throw new Error("Missing geometry row.");
    }
    await user.click(within(geomRow).getByRole("button", { name: messages.configureColumn }));
    await user.click(await screen.findByRole("checkbox", { name: messages.primaryGeometry }));
    await user.click(screen.getByRole("button", { name: messages.saveColumn }));
    const patches = calls(fetchMock).filter((call) => call.method === "PATCH");
    const geometry = patches[1];
    if (!geometry) {
      throw new Error("Missing geometry patch.");
    }
    expect(JSON.parse(String(geometry.body))).toEqual({ is_primary_geometry: true });
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("confirms before discarding unsaved column changes", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:manage", "data_resources:discover"],
      handler: (url) => {
        if (url.includes("/columns")) {
          return jsonResponse(columnPage([column(), geomColumn()]));
        }
        return jsonResponse(registered());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?section=registered&resource=15&column=nombre");
    await user.click(await screen.findByRole("checkbox", { name: messages.visibility }));
    await user.keyboard("{Escape}");
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(messages.discardColumnBody);
    await user.click(screen.getByRole("button", { name: messages.cancel }));
    expect(screen.getByRole("dialog", { name: "nombre" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: messages.visibility })).not.toBeChecked();

    await user.click(screen.getByRole("button", { name: messages.closePanel }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.cancel }));

    await user.click(screen.getByRole("link", { name: messages.records }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.cancel }));
    expect(screen.getByRole("dialog", { name: "nombre" })).toBeInTheDocument();

    const geomRow = screen.getByRole("rowheader", { name: "geom" }).closest("tr");
    if (!geomRow) {
      throw new Error("Missing geometry row.");
    }
    await user.click(within(geomRow).getByRole("button", { name: messages.configureColumn }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.discard }));
    expect(await screen.findByRole("dialog", { name: "geom" })).toBeInTheDocument();
    expect(calls(fetchMock).some((call) => call.method === "PATCH")).toBe(false);
  });

  it("keeps a second geometry from becoming primary until the first is cleared", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:manage", "data_resources:discover"],
      handler: (url, init) => {
        if ((init?.method ?? "GET") !== "GET") {
          throw new Error(`unexpected ${init?.method ?? "GET"} ${url}`);
        }
        if (url.includes("/columns")) {
          return jsonResponse(
            columnPage([
              geomColumn({ name: "otra", is_primary_geometry: true }),
              geomColumn(),
            ]),
          );
        }
        return jsonResponse(registered());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?section=registered&resource=15&column=geom");
    expect(await screen.findByText(messages.primaryGeometryHint)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: messages.primaryGeometry })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: messages.saveColumn }));
    expect(await screen.findByText(messages.columnUnchanged)).toBeInTheDocument();
    expect(calls(fetchMock).some((call) => call.method !== "GET")).toBe(false);
  });

  it("sets and clears the display SRID", async () => {
    const fetchMock = installFetch({
      permissions: ["data_resources:manage", "data_resources:discover"],
      handler: (url, init) => {
        const method = init?.method ?? "GET";
        if (method === "PATCH" && url.includes("/display-srid")) {
          const body = JSON.parse(String(init?.body)) as { display_srid: number | null };
          return jsonResponse(registered({ display_srid: body.display_srid }));
        }
        if (url.includes("/records") || method === "PUT") {
          throw new Error(`unexpected ${method} ${url}`);
        }
        if (url.includes("/columns")) {
          return jsonResponse(columnPage([geomColumn()]));
        }
        return jsonResponse(registered());
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/recursos?section=registered&resource=15");
    expect(await screen.findByText(messages.displaySridHint)).toBeInTheDocument();
    await user.type(screen.getByLabelText(messages.displaySrid), "4326");
    await user.click(screen.getByRole("button", { name: messages.saveDisplaySrid }));
    expect(await screen.findByText(messages.displaySridSaved)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.clearDisplaySrid }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.reset }));
    expect(await screen.findByText(messages.displaySridCleared)).toBeInTheDocument();
    const patches = calls(fetchMock).filter((call) => call.method === "PATCH");
    expect(patches.map((call) => JSON.parse(String(call.body)))).toEqual([
      { display_srid: 4326 },
      { display_srid: null },
    ]);
  });

  it("shows a resource without a primary key or geometry", async () => {
    installFetch({
      permissions: ["data_resources:manage", "data_resources:discover"],
      handler: (url) => {
        if (url.includes("/columns")) {
          return jsonResponse(
            columnPage([
              column({
                name: "titulo",
                display_names: null,
                display_order: null,
                structurally_editable: false,
              }),
            ]),
          );
        }
        return jsonResponse(registered({ object_type: "VIEW", object_name: "notas" }));
      },
    });
    renderAt("/admin/recursos?section=registered&resource=15");
    expect(await screen.findByText(messages.noPrimaryKeyColumn)).toBeInTheDocument();
    expect(screen.getByText(messages.noGeometryConfig)).toBeInTheDocument();
    expect(screen.queryByLabelText(messages.displaySrid)).not.toBeInTheDocument();
  });

  it("explains a missing catalog permission and a missing discovery permission", async () => {
    const discoverOnly = installFetch({
      permissions: ["data_resources:discover"],
      handler: (url) => {
        if (url.includes("/api/v1/data-resources/queryable?")) {
          return jsonResponse({ items: [], limit: 100, offset: 0, total: 0 });
        }
        throw new Error(`unexpected ${url}`);
      },
    });
    const discoverView = renderAt("/admin/recursos?section=registered");
    expect(await screen.findByText(messages.noRegistered)).toBeInTheDocument();
    expect(screen.queryByText(messages.managePermission)).not.toBeInTheDocument();
    expect(calls(discoverOnly).some((call) => call.url.includes("/api/v1/data-resources?"))).toBe(false);
    discoverView.unmount();

    installFetch({
      permissions: ["data_resources:manage"],
      handler: (url) => {
        if (url.includes("/columns")) {
          throw new Error(`unexpected ${url}`);
        }
        return jsonResponse(registered());
      },
    });
    renderAt("/admin/recursos?section=registered&resource=15");
    expect(await screen.findByText(messages.columnsNeedDiscover)).toBeInTheDocument();
  });

  it("reports 401, 403, 404 and connectivity failures", async () => {
    const forbidden = installFetch({
      permissions: ["data_resources:manage"],
      handler: () => errorBody("forbidden", "Permission denied.", 403),
    });
    const forbiddenView = renderAt("/admin/recursos?section=registered");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.forbiddenAction);
    expect(screen.getByRole("alert")).not.toHaveTextContent("Permission denied");
    forbiddenView.unmount();

    const missing = installFetch({
      permissions: ["data_resources:manage", "data_resources:discover"],
      handler: (url) => {
        if (url.includes("/columns")) {
          throw new Error(`unexpected ${url}`);
        }
        return errorBody("not_found", "The data resource does not exist.", 404);
      },
    });
    const missingView = renderAt("/admin/recursos?section=registered&resource=15");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.resourceMissing);
    expect(screen.getByRole("alert")).not.toHaveTextContent("does not exist");
    expect(calls(missing).some((call) => call.url.includes("/columns"))).toBe(false);
    missingView.unmount();

    installFetch({
      permissions: ["data_resources:manage", "data_resources:discover"],
      handler: (url) => {
        if (url.includes("/columns")) {
          return errorBody("connectivity_failed", "The database could not be reached.", 422);
        }
        return jsonResponse(registered());
      },
    });
    const connectivityView = renderAt("/admin/recursos?section=registered&resource=15");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.connectivityFailed);
    expect(screen.queryByRole("heading", { name: messages.loginTitle })).not.toBeInTheDocument();
    connectivityView.unmount();

    installFetch({
      permissions: ["data_resources:manage"],
      handler: () => errorBody("unauthenticated", "Authentication is required.", 401),
    });
    renderAt("/admin/recursos?section=registered");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(messages.sessionEnded);
    expect(navigateTo).not.toHaveBeenCalled();
    expect(calls(forbidden).some((call) => call.method !== "GET")).toBe(false);
  });

  it("shows an empty catalog", async () => {
    installFetch({
      permissions: ["data_resources:manage"],
      handler: () => jsonResponse({ items: [], limit: 50, offset: 0, total: 0 }),
    });
    renderAt("/admin/recursos?section=registered");
    expect(await screen.findByText(messages.noRegistered)).toBeInTheDocument();
  });
});

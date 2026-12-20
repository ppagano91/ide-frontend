import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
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
  return jsonResponse({ error: { code, message: "error", request_id: "req-dataset" } }, status);
}

function resource(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 4,
    source_id: 1,
    schema_name: "gis",
    object_name: "parcels",
    object_type: "TABLE",
    is_active: false,
    validation_status: "VALID",
    source_is_active: false,
    dataset_id: null,
    ...overrides,
  };
}

function dataset(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 9,
    resource_id: 4,
    code: "parcels",
    name: "Parcelas",
    description: "Predios",
    status: "INACTIVE",
    visibility: "PRIVATE",
    created_at: "2026-12-18T12:00:00Z",
    updated_at: "2026-12-18T12:00:00Z",
    resource: resource(),
    ...overrides,
  };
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
        expires_at: "2026-12-18T20:00:00Z",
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

afterEach(() => {
  vi.unstubAllGlobals();
  expect(localStorage.length).toBe(0);
});

describe("datasets", () => {
  it("lists datasets and opens the detail", async () => {
    installFetch({
      permissions: ["datasets:manage"],
      handler: (url) => {
        if (url.includes("/api/v1/datasets?")) {
          return jsonResponse({ items: [dataset()], limit: 50, offset: 0, total: 1 });
        }
        if (url.includes("/api/v1/datasets/resources")) {
          return jsonResponse({ items: [resource({ dataset_id: 9 })], limit: 50, offset: 0, total: 1 });
        }
        if (url.endsWith("/api/v1/datasets/9")) {
          return jsonResponse(dataset());
        }
        throw new Error(url);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/datasets");
    expect(await screen.findByRole("heading", { name: messages.datasetsTitle })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.datasets })).toBeInTheDocument();
    expect(await screen.findByText("gis.parcels")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: messages.openDataset }));
    expect(await screen.findByRole("heading", { name: "Parcelas" })).toBeInTheDocument();
    expect(screen.getByText(messages.datasetResourceInactive)).toBeInTheDocument();
    expect(screen.getByText(messages.datasetSourceInactive)).toBeInTheDocument();
    const back = screen.getByRole("link", { name: messages.back });
    await user.hover(back);
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent(messages.back);
    await user.click(back);
    expect(await screen.findByRole("heading", { name: messages.datasetsTitle })).toBeInTheDocument();
  });

  it("applies dataset filters from the compact action", async () => {
    const fetchMock = installFetch({
      permissions: ["datasets:manage"],
      handler: (url) => {
        if (url.includes("/api/v1/datasets?")) {
          return jsonResponse({ items: [dataset()], limit: 50, offset: 0, total: 1 });
        }
        throw new Error(url);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/datasets");
    expect(await screen.findByText("gis.parcels")).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: messages.datasetSearch }), "parcels");
    await user.selectOptions(screen.getByLabelText(messages.datasetStatus), "ACTIVE");
    const apply = screen.getByRole("button", { name: messages.applyFilters });
    expect(apply).toHaveAttribute("aria-label", messages.applyFilters);
    expect(apply).toHaveClass("icon-button");
    await user.click(apply);
    expect(
      fetchMock.mock.calls.some((call) => {
        const url = String(call[0]);
        return url.includes("/api/v1/datasets?") && url.includes("q=parcels") && url.includes("status=ACTIVE");
      }),
    ).toBe(true);
  });

  it("shows an empty list", async () => {
    installFetch({
      permissions: ["datasets:manage"],
      handler: () => jsonResponse({ items: [], limit: 50, offset: 0, total: 0 }),
    });
    renderAt("/admin/datasets");
    expect(await screen.findByText(messages.datasetsEmpty)).toBeInTheDocument();
  });

  it("creates a dataset from a registered resource", async () => {
    const fetchMock = installFetch({
      permissions: ["datasets:manage"],
      handler: (url, init) => {
        if (url.includes("/api/v1/datasets/resources")) {
          return jsonResponse({ items: [resource()], limit: 50, offset: 0, total: 1 });
        }
        if (url.endsWith("/api/v1/datasets") && init?.method === "POST") {
          return jsonResponse(dataset(), 201);
        }
        if (url.endsWith("/api/v1/datasets/9")) {
          return jsonResponse(dataset());
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/datasets/nuevo");
    expect(await screen.findByRole("option", { name: "gis.parcels" })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(messages.datasetResource), "4");
    await user.type(screen.getByLabelText(messages.datasetCode), "parcels");
    await user.type(screen.getByLabelText(messages.datasetName), "Parcelas");
    await user.click(screen.getByRole("button", { name: messages.createDataset }));
    expect(await screen.findByText(messages.datasetCreated)).toBeInTheDocument();
    const created = fetchMock.mock.calls.find((call) => (call[1] as RequestInit | undefined)?.method === "POST");
    if (!created) {
      throw new Error("missing create");
    }
    expect(JSON.parse(String((created[1] as RequestInit).body))).toEqual({
      resource_id: 4,
      code: "parcels",
      name: "Parcelas",
      description: null,
    });
    expect(new Headers((created[1] as RequestInit).headers).get("X-CSRF-Token")).toBe("csrf-test-value");
  });

  it("edits descriptive fields and associates another resource", async () => {
    const fetchMock = installFetch({
      permissions: ["datasets:manage"],
      handler: (url, init) => {
        if (url.includes("/api/v1/datasets/resources")) {
          return jsonResponse({
            items: [resource({ dataset_id: 9 }), resource({ id: 5, object_name: "roads" })],
            limit: 50,
            offset: 0,
            total: 2,
          });
        }
        if (url.endsWith("/api/v1/datasets/9") && (init?.method ?? "GET") === "GET") {
          return jsonResponse(dataset());
        }
        if (url.endsWith("/api/v1/datasets/9") && init?.method === "PATCH") {
          return jsonResponse(
            dataset({
              name: "Vías",
              resource_id: 5,
              resource: resource({ id: 5, object_name: "roads", dataset_id: 9 }),
              updated_at: "2026-12-18T13:00:00Z",
            }),
          );
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/datasets/9");
    const name = await screen.findByLabelText(messages.datasetName);
    await user.clear(name);
    await user.type(name, "Vías");
    await user.selectOptions(screen.getByLabelText(messages.datasetResource), "5");
    await user.click(screen.getByRole("button", { name: messages.save }));
    expect(await screen.findByText(messages.datasetSaved)).toBeInTheDocument();
    const patch = fetchMock.mock.calls.find((call) => (call[1] as RequestInit | undefined)?.method === "PATCH");
    if (!patch) {
      throw new Error("missing patch");
    }
    expect(JSON.parse(String((patch[1] as RequestInit).body))).toMatchObject({
      resource_id: 5,
      name: "Vías",
    });
  });

  it("activates a dataset after confirmation", async () => {
    installFetch({
      permissions: ["datasets:manage"],
      handler: (url, init) => {
        if (url.includes("/api/v1/datasets/resources")) {
          return jsonResponse({ items: [resource({ dataset_id: 9 })], limit: 50, offset: 0, total: 1 });
        }
        if (url.endsWith("/status") && init?.method === "PATCH") {
          return jsonResponse(dataset({ status: "ACTIVE", updated_at: "2026-12-18T13:00:00Z" }));
        }
        if (url.endsWith("/api/v1/datasets/9")) {
          return jsonResponse(dataset());
        }
        throw new Error(url);
      },
    });
    const user = userEvent.setup();
    renderAt("/admin/datasets/9");
    await user.click(await screen.findByRole("button", { name: messages.activateDataset }));
    const dialog = screen.getByRole("alertdialog", { name: messages.datasetActivateTitle });
    expect(dialog).toHaveTextContent(messages.datasetActivateBody);
    await user.click(within(dialog).getByRole("button", { name: messages.cancel }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.activateDataset })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.activateDataset }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: messages.activateDataset }));
    expect(await screen.findByText(messages.datasetSaved)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.deactivateDataset })).toBeInTheDocument();
  });

  it("shows validation, missing dataset and permission errors", async () => {
    installFetch({
      permissions: ["datasets:manage"],
      handler: (url, init) => {
        if (url.includes("/api/v1/datasets/resources")) {
          return jsonResponse({ items: [resource()], limit: 50, offset: 0, total: 1 });
        }
        if (init?.method === "POST") {
          return errorBody("dataset_code_conflict", 409);
        }
        throw new Error(url);
      },
    });
    const user = userEvent.setup();
    const created = renderAt("/admin/datasets/nuevo");
    expect(await screen.findByRole("option", { name: "gis.parcels" })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(messages.datasetResource), "4");
    await user.type(screen.getByLabelText(messages.datasetCode), "parcels");
    await user.type(screen.getByLabelText(messages.datasetName), "Parcelas");
    await user.click(screen.getByRole("button", { name: messages.createDataset }));
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.datasetCodeConflict);
    created.unmount();

    installFetch({
      permissions: ["datasets:manage"],
      handler: (url) => {
        if (url.includes("/resources")) {
          return jsonResponse({ items: [], limit: 50, offset: 0, total: 0 });
        }
        return errorBody("not_found", 404);
      },
    });
    const missing = renderAt("/admin/datasets/9");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.datasetMissing);
    missing.unmount();

    installFetch({
      permissions: ["data_resources:manage"],
      handler: () => {
        throw new Error("datasets must not be requested");
      },
    });
    renderAt("/admin/datasets");
    expect(await screen.findByRole("heading", { name: messages.forbiddenTitle })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.datasets })).not.toBeInTheDocument();
  });

  it("returns to access when the dataset list is unauthorized", async () => {
    installFetch({
      permissions: ["datasets:manage"],
      handler: () => errorBody("unauthenticated", 401),
    });
    renderAt("/admin/datasets");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(messages.sessionEnded);
  });
});

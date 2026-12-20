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
  return jsonResponse({ error: { code, message: "error", request_id: "req-access" } }, status);
}

function user(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 3,
    issuer,
    subject: "user-3",
    display_name: "Ana",
    email: "ana@example.com",
    is_active: true,
    profiles: [],
    permissions: [],
    created_at: "2026-12-18T12:00:00Z",
    updated_at: "2026-12-18T12:00:00Z",
    ...overrides,
  };
}

function profile(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 8,
    code: "lectores",
    name: "Lectores",
    description: null,
    is_active: true,
    permissions: [],
    created_at: "2026-12-18T12:00:00Z",
    updated_at: "2026-12-18T12:00:00Z",
    ...overrides,
  };
}

function installFetch(options: {
  permissions: readonly string[];
  isActive?: boolean;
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
        is_active: options.isActive ?? true,
      });
    }
    if (url.endsWith("/api/v1/auth/me")) {
      return jsonResponse({
        subject: "user-1",
        issuer,
        permissions: options.permissions,
        is_active: options.isActive ?? true,
      });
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

describe("access administration", () => {
  it("lists users, searches, and opens the detail", async () => {
    const fetchMock = installFetch({
      permissions: ["users:manage"],
      handler: (url) => {
        if (url.includes("/api/v1/users?")) {
          const query = new URL(url).searchParams.get("q");
          return jsonResponse({
            items: query === "Ana" ? [user()] : [user(), user({ id: 4, display_name: "Luis", subject: "user-4" })],
            limit: 50,
            offset: 0,
            total: query === "Ana" ? 1 : 2,
          });
        }
        if (url.endsWith("/api/v1/users/3")) {
          return jsonResponse(user());
        }
        if (url.endsWith("/api/v1/profiles")) {
          return jsonResponse([profile()]);
        }
        throw new Error(url);
      },
    });
    const userEventApi = userEvent.setup();
    renderAt("/admin/usuarios");
    expect(await screen.findByRole("heading", { name: messages.usersTitle })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.users })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.profiles })).not.toBeInTheDocument();
    expect(await screen.findByText("Ana")).toBeInTheDocument();
    expect(screen.getByText("Luis")).toBeInTheDocument();
    await userEventApi.type(screen.getByRole("textbox", { name: messages.userSearch }), "Ana");
    const search = screen.getByRole("button", { name: messages.userSearch });
    expect(search).toHaveAttribute("aria-label", messages.userSearch);
    expect(search).toHaveClass("icon-button");
    await userEventApi.click(search);
    expect(await screen.findByText("Ana")).toBeInTheDocument();
    expect(screen.queryByText("Luis")).not.toBeInTheDocument();
    await userEventApi.click(screen.getByRole("link", { name: messages.userDetail }));
    expect(await screen.findByRole("heading", { name: "Ana" })).toBeInTheDocument();
    expect(screen.getByText("ana@example.com")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some((call) => String(call[0]).includes("q=Ana"))).toBe(true);
  });

  it("disables a user after confirmation and assigns a profile", async () => {
    let active = true;
    let assigned = false;
    installFetch({
      permissions: ["users:manage"],
      handler: (url, init) => {
        if (url.endsWith("/api/v1/users/3") && (init?.method ?? "GET") === "GET") {
          return jsonResponse(
            user({
              is_active: active,
              profiles: assigned ? [{ id: 8, code: "lectores", name: "Lectores", is_active: true }] : [],
            }),
          );
        }
        if (url.endsWith("/api/v1/profiles")) {
          return jsonResponse([profile()]);
        }
        if (url.endsWith("/api/v1/users/3/status")) {
          active = false;
          return jsonResponse(user({ is_active: false }));
        }
        if (url.endsWith("/api/v1/users/3/profiles/8") && init?.method === "PUT") {
          assigned = true;
          return jsonResponse(
            user({
              is_active: active,
              profiles: [{ id: 8, code: "lectores", name: "Lectores", is_active: true }],
            }),
          );
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const userEventApi = userEvent.setup();
    renderAt("/admin/usuarios/3");
    expect(await screen.findByRole("heading", { name: "Ana" })).toBeInTheDocument();
    await userEventApi.click(screen.getByRole("button", { name: messages.disableUser }));
    const dialog = await screen.findByRole("alertdialog");
    await userEventApi.click(within(dialog).getByRole("button", { name: messages.disableUser }));
    expect(await screen.findByText(messages.userSaved)).toBeInTheDocument();
    expect(screen.getByText(messages.userInactive)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.assignProfile })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.removeProfile })).not.toBeInTheDocument();
    const profileBox = screen.getByRole("checkbox", { name: "Lectores" });
    expect(profileBox).not.toBeChecked();
    await userEventApi.click(profileBox);
    expect(await screen.findByRole("checkbox", { name: "Lectores" })).toBeChecked();
    expect(screen.getByRole("columnheader", { name: messages.profileColumn })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: messages.assignedColumn })).toBeInTheDocument();
  });

  it("removes a profile after confirmation and restores the checkbox on cancel", async () => {
    let assigned = true;
    const fetchMock = installFetch({
      permissions: ["users:manage"],
      handler: (url, init) => {
        if (url.endsWith("/api/v1/users/3") && (init?.method ?? "GET") === "GET") {
          return jsonResponse(
            user({
              profiles: assigned ? [{ id: 8, code: "lectores", name: "Lectores", is_active: true }] : [],
            }),
          );
        }
        if (url.endsWith("/api/v1/profiles")) {
          return jsonResponse([profile()]);
        }
        if (url.endsWith("/api/v1/users/3/profiles/8") && init?.method === "DELETE") {
          assigned = false;
          return jsonResponse(user({ profiles: [] }));
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const userEventApi = userEvent.setup();
    renderAt("/admin/usuarios/3");
    const box = await screen.findByRole("checkbox", { name: "Lectores" });
    expect(box).toBeChecked();
    await userEventApi.click(box);
    const dialog = await screen.findByRole("alertdialog");
    await userEventApi.click(within(dialog).getByRole("button", { name: messages.cancel }));
    expect(screen.getByRole("checkbox", { name: "Lectores" })).toBeChecked();
    expect(fetchMock.mock.calls.some((call) => (call[1] as RequestInit | undefined)?.method === "DELETE")).toBe(
      false,
    );
    await userEventApi.click(screen.getByRole("checkbox", { name: "Lectores" }));
    await userEventApi.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: messages.removeProfile }),
    );
    expect(await screen.findByRole("checkbox", { name: "Lectores" })).not.toBeChecked();
  });

  it("keeps a profile assigned when removal hits the last administrator", async () => {
    installFetch({
      permissions: ["users:manage"],
      handler: (url, init) => {
        if (url.endsWith("/api/v1/users/3") && (init?.method ?? "GET") === "GET") {
          return jsonResponse(
            user({
              profiles: [{ id: 1, code: "administrator", name: "Administrador", is_active: true }],
            }),
          );
        }
        if (url.endsWith("/api/v1/profiles")) {
          return jsonResponse([profile({ id: 1, code: "administrator", name: "Administrador" })]);
        }
        if (url.endsWith("/api/v1/users/3/profiles/1") && init?.method === "DELETE") {
          return errorBody("last_admin", 409);
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const userEventApi = userEvent.setup();
    renderAt("/admin/usuarios/3");
    await userEventApi.click(await screen.findByRole("checkbox", { name: "Administrador" }));
    await userEventApi.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: messages.removeProfile }),
    );
    expect(await screen.findByText(/Debe quedar al menos un administrador activo/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Administrador" })).toBeChecked();
  });

  it("restores a profile checkbox when the assignment fails", async () => {
    installFetch({
      permissions: ["users:manage"],
      handler: (url, init) => {
        if (url.endsWith("/api/v1/users/3") && (init?.method ?? "GET") === "GET") {
          return jsonResponse(user());
        }
        if (url.endsWith("/api/v1/profiles")) {
          return jsonResponse([profile()]);
        }
        if (url.endsWith("/api/v1/users/3/profiles/8") && init?.method === "PUT") {
          return errorBody("permission_escalation", 403);
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const userEventApi = userEvent.setup();
    renderAt("/admin/usuarios/3");
    const box = await screen.findByRole("checkbox", { name: "Lectores" });
    await userEventApi.click(box);
    expect(await screen.findByText(/No podés otorgar un permiso que no tenés/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Lectores" })).not.toBeChecked();
  });

  it("creates a profile and assigns a permission", async () => {
    let permissions: string[] = [];
    installFetch({
      permissions: ["profiles:manage", "datasets:manage"],
      handler: (url, init) => {
        if (url.endsWith("/api/v1/profiles") && (init?.method ?? "GET") === "GET") {
          return jsonResponse([profile()]);
        }
        if (url.endsWith("/api/v1/permissions")) {
          return jsonResponse([
            { code: "users:manage", name: "Administrar usuarios" },
            { code: "datasets:manage", name: "Administrar datasets" },
          ]);
        }
        if (url.endsWith("/api/v1/profiles") && init?.method === "POST") {
          return jsonResponse(profile({ id: 9, code: "editores", name: "Editores" }), 201);
        }
        if (url.endsWith("/api/v1/profiles/9")) {
          return jsonResponse(profile({ id: 9, code: "editores", name: "Editores", permissions }));
        }
        if (url.includes("/api/v1/profiles/9/permissions/") && init?.method === "PUT") {
          permissions = ["datasets:manage"];
          return jsonResponse(profile({ id: 9, code: "editores", name: "Editores", permissions }));
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const userEventApi = userEvent.setup();
    renderAt("/admin/perfiles");
    expect(await screen.findByRole("heading", { name: messages.profilesTitle })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.profiles })).toBeInTheDocument();
    await userEventApi.click(screen.getByRole("link", { name: messages.createProfile }));
    await userEventApi.type(screen.getByLabelText(messages.profileCode), "editores");
    await userEventApi.type(screen.getByLabelText(messages.profileName), "Editores");
    await userEventApi.click(screen.getByRole("button", { name: messages.createProfile }));
    expect(await screen.findByText(messages.profileCreated)).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Editores" })).toBeInTheDocument();
    expect(screen.queryByText("0 de 2")).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: messages.assignedColumn })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: messages.permissionColumn })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: messages.profileCode })).toBeInTheDocument();
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes.map((box) => box.id)).toEqual([
      "profile-permission-datasets:manage",
      "profile-permission-users:manage",
    ]);
    expect(screen.queryByRole("button", { name: messages.assignPermission })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Administrar usuarios" })).toBeDisabled();
    await userEventApi.click(screen.getByRole("checkbox", { name: "Administrar datasets" }));
    expect(await screen.findByRole("checkbox", { name: "Administrar datasets" })).toBeChecked();
    expect(screen.queryByRole("button", { name: messages.removePermission })).not.toBeInTheDocument();
  });

  it("restores a permission checkbox when the assignment fails", async () => {
    installFetch({
      permissions: ["profiles:manage", "datasets:manage"],
      handler: (url, init) => {
        if (url.endsWith("/api/v1/permissions")) {
          return jsonResponse([{ code: "datasets:manage", name: "Administrar datasets" }]);
        }
        if (url.endsWith("/api/v1/profiles/8")) {
          return jsonResponse(profile());
        }
        if (url.includes("/api/v1/profiles/8/permissions/") && init?.method === "PUT") {
          return errorBody("permission_escalation", 403);
        }
        throw new Error(`${init?.method ?? "GET"} ${url}`);
      },
    });
    const userEventApi = userEvent.setup();
    renderAt("/admin/perfiles/8");
    const box = await screen.findByRole("checkbox", { name: "Administrar datasets" });
    expect(box).not.toBeChecked();
    await userEventApi.click(box);
    expect(await screen.findByText(/No podés otorgar un permiso que no tenés/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Administrar datasets" })).not.toBeChecked();
  });

  it("disables a permission checkbox while its request is pending", async () => {
    let release: (response: Response) => void = () => {};
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/session")) {
        return jsonResponse({
          authenticated: true,
          subject: "user-1",
          issuer,
          permissions: ["profiles:manage", "datasets:manage"],
          csrf_token: "csrf-test-value",
          expires_at: "2026-12-18T20:00:00Z",
          is_active: true,
        });
      }
      if (url.endsWith("/api/v1/auth/me")) {
        return jsonResponse({
          subject: "user-1",
          issuer,
          permissions: ["profiles:manage", "datasets:manage"],
          is_active: true,
        });
      }
      if (url.endsWith("/api/v1/permissions")) {
        return jsonResponse([{ code: "datasets:manage", name: "Administrar datasets" }]);
      }
      if (url.endsWith("/api/v1/profiles/8") && (init?.method ?? "GET") === "GET") {
        return jsonResponse(profile({ permissions: ["datasets:manage"] }));
      }
      if (url.includes("/api/v1/profiles/8/permissions/") && init?.method === "DELETE") {
        return new Promise<Response>((resolve) => {
          release = resolve;
        });
      }
      throw new Error(`${init?.method ?? "GET"} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    const userEventApi = userEvent.setup();
    renderAt("/admin/perfiles/8");
    const box = await screen.findByRole("checkbox", { name: "Administrar datasets" });
    expect(box).toBeChecked();
    await userEventApi.click(box);
    expect(screen.getByRole("checkbox", { name: "Administrar datasets" })).toBeDisabled();
    release(jsonResponse(profile({ permissions: [] })));
    expect(await screen.findByRole("checkbox", { name: "Administrar datasets" })).not.toBeChecked();
  });

  it("shows the last administrator error", async () => {
    installFetch({
      permissions: ["users:manage"],
      handler: (url, init) => {
        if (url.endsWith("/api/v1/users/3") && (init?.method ?? "GET") === "GET") {
          return jsonResponse(user());
        }
        if (url.endsWith("/api/v1/profiles")) {
          return jsonResponse([]);
        }
        if (url.endsWith("/api/v1/users/3/status")) {
          return errorBody("last_admin", 409);
        }
        throw new Error(url);
      },
    });
    const userEventApi = userEvent.setup();
    renderAt("/admin/usuarios/3");
    expect(await screen.findByRole("heading", { name: "Ana" })).toBeInTheDocument();
    await userEventApi.click(screen.getByRole("button", { name: messages.disableUser }));
    const dialog = await screen.findByRole("alertdialog");
    await userEventApi.click(within(dialog).getByRole("button", { name: messages.disableUser }));
    expect(await screen.findByText(/Debe quedar al menos un administrador activo/)).toBeInTheDocument();
  });

  it("hides user administration without the permission", async () => {
    installFetch({ permissions: ["datasets:manage"] });
    renderAt("/admin/usuarios");
    expect(await screen.findByRole("heading", { name: messages.forbiddenTitle })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.users })).not.toBeInTheDocument();
  });

  it("shows a disabled session without administration permissions", async () => {
    installFetch({ permissions: ["users:manage", "profiles:manage"], isActive: false });
    renderAt("/admin");
    expect(await screen.findByText(messages.userInactive)).toBeInTheDocument();
    expect(screen.getByText(messages.noPermissions)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.users })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.profiles })).not.toBeInTheDocument();
  });
});

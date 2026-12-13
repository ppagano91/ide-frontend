import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "../app/router/index.tsx";
import { messages } from "../i18n/messages.ts";
import { AuthProvider } from "../features/auth/AuthProvider.tsx";
import { ThemeProvider } from "./ThemeProvider.tsx";
import { sidebarKey, themeKey } from "./storage.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const issuer = "https://idp.example/realms/ide";

type MediaState = { dark: boolean; narrow: boolean };

function installMedia(initial?: Partial<MediaState>) {
  const state: MediaState = { dark: false, narrow: false, ...initial };
  const listeners = new Set<() => void>();
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      if (query.includes("max-width")) {
        return state.narrow;
      }
      if (query.includes("prefers-color-scheme")) {
        return state.dark;
      }
      return false;
    },
    media: query,
    addEventListener: (_event: string, listener: () => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_event: string, listener: () => void) => {
      listeners.delete(listener);
    },
  }));
  return {
    state,
    notify() {
      listeners.forEach((listener) => listener());
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function installFetch(permissions: readonly string[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/session")) {
        return jsonResponse({
          authenticated: true,
          subject: "11111111-1111-1111-1111-111111111111",
          issuer,
          permissions,
          csrf_token: "csrf-test-value",
          expires_at: "2026-12-10T03:00:00Z",
          display_name: "Ana Pérez",
        });
      }
      if (url.endsWith("/api/v1/auth/me")) {
        return jsonResponse({
          subject: "11111111-1111-1111-1111-111111111111",
          issuer,
          permissions,
          display_name: "Ana Pérez",
        });
      }
      if (url.includes("/api/v1/data-sources") || url.includes("/api/v1/data-resources")) {
        return jsonResponse({ items: [], limit: 20, offset: 0, total: 0 });
      }
      throw new Error(`unexpected ${url}`);
    }),
  );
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

describe("visual preferences", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.removeAttribute("data-theme-choice");
    installMedia();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("applies light, dark and the system preference without storing a choice until the user changes it", async () => {
    const media = installMedia({ dark: true });
    installFetch([]);
    renderAt("/");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(localStorage.length).toBe(0);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByRole("radio", { name: messages.themeSystem })).toBeChecked();

    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: messages.themeLight }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem(themeKey)).toBe("light");

    await user.click(screen.getByRole("radio", { name: messages.themeDark }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(themeKey)).toBe("dark");

    await user.click(screen.getByRole("radio", { name: messages.themeSystem }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    media.state.dark = false;
    media.notify();
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("restores the saved theme", async () => {
    localStorage.setItem(themeKey, "dark");
    installFetch([]);
    renderAt("/");
    expect(await screen.findByRole("radio", { name: messages.themeDark })).toBeChecked();
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("sets the theme before the application module and does not write storage during startup", () => {
    const html = readFileSync(join(root, "index.html"), "utf8");
    const stylesheet = readFileSync(join(root, "src/styles/global.css"), "utf8");
    expect(html.indexOf("dataset.theme")).toBeGreaterThan(-1);
    expect(html.indexOf("dataset.theme")).toBeLessThan(html.indexOf('src="/src/main.tsx"'));
    expect(html).toContain('localStorage.getItem("ide-theme")');
    expect(html).not.toContain("setItem");
    expect(stylesheet).toContain('[data-theme="dark"]');
    expect(stylesheet).toContain(".icon-button:focus-visible .tooltip");
    expect(stylesheet).toContain(".frame-collapsed .sidenav .nav-link:focus-visible .tooltip");
  });

  it("collapses the sidebar, keeps navigation and permissions, and restores the choice", async () => {
    installFetch(["data_sources:manage", "data_resources:discover"]);
    const user = userEvent.setup();
    const first = renderAt("/admin");
    expect(await screen.findByRole("heading", { name: messages.adminTitle })).toBeInTheDocument();
    expect(document.querySelector("[data-sidebar]")).toHaveAttribute("data-sidebar", "expanded");
    expect(screen.getByRole("link", { name: messages.connections })).toBeInTheDocument();
    expect(localStorage.length).toBe(0);

    const collapse = screen.getByRole("button", { name: messages.collapseSidebar });
    collapse.focus();
    expect(collapse.querySelector("[role='tooltip']")).toHaveTextContent(messages.collapseSidebar);
    await user.click(collapse);
    expect(document.querySelector("[data-sidebar]")).toHaveAttribute("data-sidebar", "collapsed");
    expect(document.querySelector(".frame-collapsed")).not.toBeNull();
    expect(localStorage.getItem(sidebarKey)).toBe("collapsed");
    expect(screen.getByRole("link", { name: messages.adminHome })).toHaveClass("nav-link", "active");
    await user.click(screen.getByRole("link", { name: messages.connections }));
    expect(await screen.findByRole("heading", { name: messages.connectionsTitle })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.connections })).toHaveClass("active");
    first.unmount();

    renderAt("/admin/conexiones");
    expect(await screen.findByRole("heading", { name: messages.connectionsTitle })).toBeInTheDocument();
    expect(document.querySelector("[data-sidebar]")).toHaveAttribute("data-sidebar", "collapsed");
    expect(screen.getByRole("link", { name: messages.resources })).toBeInTheDocument();
  });

  it("hides sections the session cannot access while the sidebar is collapsed", async () => {
    localStorage.setItem(sidebarKey, "collapsed");
    installFetch(["data_resources:discover"]);
    renderAt("/admin");
    expect(await screen.findByRole("heading", { name: messages.adminTitle })).toBeInTheDocument();
    expect(document.querySelector("[data-sidebar]")).toHaveAttribute("data-sidebar", "collapsed");
    expect(screen.queryByRole("link", { name: messages.connections })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.resources })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.records })).toBeInTheDocument();
  });

  it("moves between sidebar sections with the keyboard", async () => {
    installFetch(["data_sources:manage"]);
    const user = userEvent.setup();
    renderAt("/admin");
    const home = await screen.findByRole("link", { name: messages.adminHome });
    home.focus();
    await user.tab();
    expect(screen.getByRole("link", { name: messages.connections })).toHaveFocus();
  });

  it("uses a temporary menu on a narrow viewport", async () => {
    installMedia({ narrow: true });
    installFetch(["data_sources:manage", "data_resources:discover"]);
    const user = userEvent.setup();
    renderAt("/admin");
    expect(await screen.findByRole("heading", { name: messages.adminTitle })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.connections })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.openMenu }));
    const connections = await screen.findByRole("link", { name: messages.connections });
    expect(connections).toBeVisible();
    await user.click(connections);
    expect(await screen.findByRole("heading", { name: messages.connectionsTitle })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.resources })).not.toBeInTheDocument();
  });
});

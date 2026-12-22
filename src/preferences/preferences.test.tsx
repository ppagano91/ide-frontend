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

  it("starts in light mode and toggles to dark without storing a choice until the user changes it", async () => {
    installFetch([]);
    const user = userEvent.setup();
    renderAt("/");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(localStorage.length).toBe(0);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: messages.activateDark });
    await user.hover(toggle);
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent(messages.activateDark);
    await user.click(toggle);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(themeKey)).toBe("dark");
    expect(screen.getByRole("button", { name: messages.activateLight })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.activateLight }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem(themeKey)).toBe("light");
  });

  it("restores the saved theme and treats a stored system choice as light", async () => {
    localStorage.setItem(themeKey, "dark");
    installFetch([]);
    const first = renderAt("/");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.activateLight })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("dark");
    first.unmount();
    localStorage.setItem(themeKey, "system");
    renderAt("/");
    expect(await screen.findByRole("heading", { name: messages.publicTitle })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.activateDark })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("applies the saved theme on a page that has no theme control", async () => {
    localStorage.setItem(themeKey, "dark");
    installFetch([]);
    renderAt("/no-existe");
    expect(await screen.findByRole("heading", { name: messages.notFoundTitle })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.queryByRole("button", { name: messages.activateDark })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.activateLight })).not.toBeInTheDocument();
  });

  it("shows the theme tooltip from the keyboard and hides it on the next control", async () => {
    installFetch([]);
    const user = userEvent.setup();
    renderAt("/");
    await screen.findByRole("heading", { name: messages.publicTitle });
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    await user.tab();
    expect(screen.getByRole("button", { name: messages.activateDark })).toHaveFocus();
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent(messages.activateDark);
    await user.tab();
    expect(screen.getByRole("button", { name: messages.logout })).toHaveFocus();
    expect(screen.getAllByRole("tooltip", { hidden: true })).toHaveLength(1);
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent(messages.logout);
  });

  it("sets the theme before the application module and does not write storage during startup", () => {
    const html = readFileSync(join(root, "index.html"), "utf8");
    const stylesheet = readFileSync(join(root, "src/styles/global.css"), "utf8");
    expect(html.indexOf("dataset.theme")).toBeGreaterThan(-1);
    expect(html.indexOf("dataset.theme")).toBeLessThan(html.indexOf('src="/src/main.tsx"'));
    expect(html).toContain('var theme = "light"');
    expect(html).toContain('localStorage.getItem("ide-theme")');
    expect(html).not.toContain("setItem");
    expect(html).not.toContain("prefers-color-scheme");
    expect(stylesheet).toContain('[data-theme="dark"]');
    expect(stylesheet).toContain("position: fixed");
    expect(stylesheet).toContain("pointer-events: none");
  });

  it("collapses the sidebar, keeps navigation and permissions, and restores the choice", async () => {
    installFetch(["data_sources:manage", "data_resources:discover"]);
    const user = userEvent.setup();
    const first = renderAt("/admin");
    expect(await screen.findByRole("heading", { name: "Ana Pérez" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: messages.activateDark })).toHaveLength(1);
    expect(document.querySelector("[data-sidebar]")).toHaveAttribute("data-sidebar", "expanded");
    expect(screen.getByRole("link", { name: messages.connections })).toBeInTheDocument();
    expect(localStorage.length).toBe(0);

    const collapse = screen.getByRole("button", { name: messages.collapseSidebar });
    await user.hover(collapse);
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent(messages.collapseSidebar);
    await user.unhover(collapse);
    await user.click(collapse);
    expect(document.querySelector("[data-sidebar]")).toHaveAttribute("data-sidebar", "collapsed");
    expect(document.querySelector(".frame-collapsed")).not.toBeNull();
    expect(localStorage.getItem(sidebarKey)).toBe("collapsed");
    expect(screen.getByRole("link", { name: messages.adminHome })).toHaveClass("nav-link", "active");
    const connections = screen.getByRole("link", { name: messages.connections });
    await user.hover(connections);
    expect(screen.getByRole("tooltip", { hidden: true })).toHaveTextContent(messages.connections);
    await user.click(connections);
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
    expect(await screen.findByRole("heading", { name: "Ana Pérez" })).toBeInTheDocument();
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
    expect(await screen.findByRole("heading", { name: "Ana Pérez" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.connections })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.openMenu }));
    const connections = await screen.findByRole("link", { name: messages.connections });
    expect(connections).toBeVisible();
    await user.click(connections);
    expect(await screen.findByRole("heading", { name: messages.connectionsTitle })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.resources })).not.toBeInTheDocument();
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "../../app/router/index.tsx";
import { messages } from "../../i18n/messages.ts";
import { AuthProvider } from "../auth/AuthProvider.tsx";
import { ThemeProvider } from "../../preferences/ThemeProvider.tsx";
import { basemapKey } from "../../preferences/storage.ts";
import { OPENFREEMAP_DARK_URL, OPENFREEMAP_POSITRON_URL, availableBasemaps } from "./basemaps.ts";
import { initialMapView, resolveMapStyleUrl } from "./config.ts";
import { preserveOverlayStyle } from "./overlay-style.ts";

const maps = vi.hoisted(() => [] as FakeMap[]);

type FakeMap = {
  options: {
    style?: string;
    center?: [number, number];
    zoom?: number;
    keyboard?: boolean;
    interactive?: boolean;
    locale?: Record<string, string>;
  };
  addControl: ReturnType<typeof vi.fn>;
  resize: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  setStyle: ReturnType<typeof vi.fn>;
  on: ReturnType<typeof vi.fn>;
  once: ReturnType<typeof vi.fn>;
  off: ReturnType<typeof vi.fn>;
  emit: (event: string) => void;
  center: [number, number];
  zoom: number;
  bearing: number;
  getCenter: () => { lng: number; lat: number };
  getZoom: () => number;
  getBearing: () => number;
};

vi.mock("maplibre-gl", () => {
  class Map {
    options: FakeMap["options"];
    handlers = new globalThis.Map<string, () => void>();
    addControl = vi.fn();
    resize = vi.fn();
    remove = vi.fn();
    center: [number, number];
    zoom: number;
    bearing = 12;
    on = vi.fn((event: string, handler: () => void) => {
      this.handlers.set(event, handler);
      if (event === "load" && !Map.failLoad) {
        queueMicrotask(handler);
      }
    });
    once = vi.fn((event: string, handler: () => void) => {
      this.handlers.set(event, handler);
    });
    off = vi.fn((event: string) => {
      this.handlers.delete(event);
    });
    setStyle = vi.fn((style: string) => {
      this.options.style = style;
      this.styleCalls.push(style);
      if (Map.deferStyle) {
        return;
      }
      if (Map.failStyles.has(style)) {
        queueMicrotask(() => this.handlers.get("error")?.());
        return;
      }
      queueMicrotask(() => this.handlers.get("style.load")?.());
    });
    styleCalls: string[] = [];
    static failLoad = false;
    static failConstruct = false;
    static deferStyle = false;
    static failStyles = new Set<string>();
    constructor(options: FakeMap["options"] & { center?: [number, number]; zoom?: number }) {
      if (Map.failConstruct) {
        throw new Error("map failed");
      }
      this.options = options;
      this.center = options.center ?? [0, 0];
      this.zoom = options.zoom ?? 0;
      maps.push(this);
      if (Map.failLoad) {
        queueMicrotask(() => this.handlers.get("error")?.());
      }
    }
    getCenter() {
      return { lng: this.center[0], lat: this.center[1] };
    }
    getZoom() {
      return this.zoom;
    }
    getBearing() {
      return this.bearing;
    }
    emit(event: string) {
      this.handlers.get(event)?.();
    }
  }
  class NavigationControl {
    options: unknown;
    constructor(options?: unknown) {
      this.options = options;
    }
  }
  class FullscreenControl {
    options: unknown;
    constructor(options?: unknown) {
      this.options = options;
    }
  }
  class ScaleControl {
    options: unknown;
    constructor(options?: unknown) {
      this.options = options;
    }
  }
  return { Map, NavigationControl, FullscreenControl, ScaleControl, setWorkerUrl: vi.fn() };
});

vi.mock("./map-runtime.ts", () => ({
  ensureMapWorker: vi.fn(),
}));

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function installAnonymousSession() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/session")) {
        return jsonResponse({ authenticated: false });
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

describe("public viewer", () => {
  beforeEach(() => {
    maps.length = 0;
    installAnonymousSession();
  });

  afterEach(async () => {
    const maplibre = await import("maplibre-gl");
    const MapClass = maplibre.Map as unknown as {
      failConstruct: boolean;
      failLoad: boolean;
      deferStyle: boolean;
      failStyles: Set<string>;
    };
    MapClass.failConstruct = false;
    MapClass.failLoad = false;
    MapClass.deferStyle = false;
    MapClass.failStyles.clear();
    vi.unstubAllEnvs();
  });

  it("opens the viewer without a session and without the administrative sidebar", async () => {
    renderAt("/visor");
    expect(await screen.findByRole("heading", { name: messages.viewerTitle })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: messages.publicNavigation })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.viewer })).toHaveAttribute("href", "/visor");
    expect(screen.getByRole("heading", { name: messages.viewerLayers })).toBeInTheDocument();
    expect(screen.getByText(messages.viewerLayersEmpty)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: messages.connections })).not.toBeInTheDocument();
    expect(screen.queryByText("ide:manzanas_caba")).not.toBeInTheDocument();
    expect(screen.queryByText("ide:vc_subte_red")).not.toBeInTheDocument();
    expect(document.querySelector(".sidenav")).toBeNull();
  });

  it("reaches the viewer from the public home", async () => {
    const user = userEvent.setup();
    renderAt("/");
    await screen.findByRole("heading", { name: messages.publicTitle });
    await user.click(screen.getByRole("link", { name: messages.viewer }));
    expect(await screen.findByRole("region", { name: messages.viewerMap })).toBeInTheDocument();
  });

  it("creates one map on CABA with the public basemap and the basic controls", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    renderAt("/visor");
    expect(await screen.findByRole("region", { name: messages.viewerMap })).toBeInTheDocument();
    await vi.waitFor(() => {
      expect(maps).toHaveLength(1);
    });
    const map = maps[0];
    expect(map?.options.style).toBe("https://tiles.openfreemap.org/styles/liberty");
    expect(map?.options.center).toEqual(initialMapView.center);
    expect(map?.options.zoom).toBe(initialMapView.zoom);
    expect(map?.options.keyboard).toBe(true);
    expect(map?.options.interactive).toBe(true);
    expect(map?.options.locale?.["NavigationControl.ZoomIn"]).toBe(messages.viewerZoomIn);
    expect(map?.options.locale?.["FullscreenControl.Enter"]).toBe(messages.viewerFullscreen);
    const controls = map?.addControl.mock.calls.map((call) => call[0]?.constructor?.name);
    expect(controls).toEqual(["NavigationControl", "FullscreenControl", "ScaleControl"]);
    expect(map?.addControl.mock.calls[0]?.[1]).toBe("top-right");
    expect(map?.addControl.mock.calls[1]?.[1]).toBe("top-right");
    expect(map?.addControl.mock.calls[1]?.[0]?.options).toEqual({ pseudo: true });
    expect(map?.addControl.mock.calls[2]?.[1]).toBe("bottom-left");
    expect(await screen.findByRole("heading", { name: messages.viewerLayers })).toBeInTheDocument();
    expect(screen.queryByText(messages.viewerMapLoading)).not.toBeInTheDocument();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("closes and reopens the layer panel and resizes the map", async () => {
    const user = userEvent.setup();
    renderAt("/visor");
    await vi.waitFor(() => {
      expect(maps).toHaveLength(1);
    });
    const map = maps[0];
    await user.click(screen.getByRole("button", { name: messages.closeLayerPanel }));
    expect(screen.queryByText(messages.viewerLayersEmpty)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.openLayerPanel })).toBeInTheDocument();
    await vi.waitFor(() => {
      expect(map?.resize).toHaveBeenCalled();
    });
    await user.click(screen.getByRole("button", { name: messages.openLayerPanel }));
    expect(screen.getByText(messages.viewerLayersEmpty)).toBeInTheDocument();
  });

  it("uses the dark basemap automatically and keeps the same map instance", async () => {
    const user = userEvent.setup();
    const view = renderAt("/visor");
    await vi.waitFor(() => {
      expect(maps).toHaveLength(1);
    });
    const map = maps[0];
    await user.click(screen.getByRole("button", { name: messages.activateDark }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    await vi.waitFor(() => {
      expect(map?.setStyle).toHaveBeenCalledWith(
        OPENFREEMAP_DARK_URL,
        expect.objectContaining({ diff: false }),
      );
    });
    expect(maps).toHaveLength(1);
    expect(map?.remove).not.toHaveBeenCalled();
    expect(map?.getCenter()).toEqual({ lng: initialMapView.center[0], lat: initialMapView.center[1] });
    expect(map?.getZoom()).toBe(initialMapView.zoom);
    expect(map?.getBearing()).toBe(12);
    view.unmount();
    expect(map?.remove).toHaveBeenCalledTimes(1);
  });

  it("keeps a manual basemap when the theme changes", async () => {
    const user = userEvent.setup();
    renderAt("/visor");
    await vi.waitFor(() => {
      expect(maps).toHaveLength(1);
    });
    await user.click(screen.getByRole("button", { name: messages.basemapControl }));
    await user.click(screen.getByRole("option", { name: messages.basemapLight }));
    await vi.waitFor(() => {
      expect(maps[0]?.options.style).toBe(OPENFREEMAP_POSITRON_URL);
    });
    const styleCalls = maps[0]?.setStyle.mock.calls.length ?? 0;
    await user.click(screen.getByRole("button", { name: messages.activateDark }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(maps).toHaveLength(1);
    expect(maps[0]?.setStyle.mock.calls.length).toBe(styleCalls);
    expect(maps[0]?.options.style).toBe(OPENFREEMAP_POSITRON_URL);
    expect(localStorage.getItem(basemapKey)).toBe("light");
  });

  it("hides satellite and topographic maps until a provider is configured", async () => {
    const user = userEvent.setup();
    renderAt("/visor");
    await screen.findByRole("button", { name: messages.basemapControl });
    await user.click(screen.getByRole("button", { name: messages.basemapControl }));
    expect(screen.getByRole("option", { name: messages.basemapAuto })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("option", { name: messages.basemapStreets })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: messages.basemapSatellite })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: messages.basemapTopo })).not.toBeInTheDocument();
  });

  it("restores automatic mode when a saved basemap is no longer available", async () => {
    localStorage.setItem(basemapKey, "satellite");
    renderAt("/visor");
    await vi.waitFor(() => {
      expect(maps[0]?.options.style).toBe("https://tiles.openfreemap.org/styles/liberty");
    });
    expect(screen.queryByRole("option", { name: messages.basemapSatellite })).not.toBeInTheDocument();
  });

  it("recovers the previous basemap when a style fails and ignores a stale style load", async () => {
    const maplibre = await import("maplibre-gl");
    const MapClass = maplibre.Map as unknown as { deferStyle: boolean; failStyles: Set<string> };
    const user = userEvent.setup();
    renderAt("/visor");
    await vi.waitFor(() => {
      expect(maps).toHaveLength(1);
    });
    MapClass.failStyles.add(OPENFREEMAP_POSITRON_URL);
    await user.click(screen.getByRole("button", { name: messages.basemapControl }));
    await user.click(screen.getByRole("option", { name: messages.basemapLight }));
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.basemapStyleError);
    await vi.waitFor(() => {
      expect(maps[0]?.options.style).toBe("https://tiles.openfreemap.org/styles/liberty");
    });
    expect(maps).toHaveLength(1);

    MapClass.failStyles.clear();
    MapClass.deferStyle = true;
    await user.click(screen.getByRole("button", { name: messages.basemapControl }));
    await user.click(screen.getByRole("option", { name: messages.basemapDark }));
    await user.click(screen.getByRole("button", { name: messages.basemapControl }));
    await user.click(screen.getByRole("option", { name: messages.basemapStreets }));
    const map = maps[0] as FakeMap & { emit: (event: string) => void };
    map.emit("style.load");
    map.emit("style.load");
    await vi.waitFor(() => {
      expect(map.options.style).toBe("https://tiles.openfreemap.org/styles/liberty");
    });
    expect(maps).toHaveLength(1);
  });

  it("lists configured satellite and topographic styles without exposing an unconfigured key", () => {
    const options = availableBasemaps({
      satellite: "https://maps.example/satellite.json",
      mapTilerKey: "public-browser-key",
    });
    expect(options.map((option) => option.id)).toEqual([
      "streets",
      "light",
      "dark",
      "satellite",
      "topo",
    ]);
    expect(options.find((option) => option.id === "satellite")?.styleUrl).toBe(
      "https://maps.example/satellite.json",
    );
    expect(options.find((option) => option.id === "topo")?.styleUrl).toContain(
      "https://api.maptiler.com/maps/topo-v4/style.json?key=",
    );
    expect(availableBasemaps({}).map((option) => option.id)).toEqual(["streets", "light", "dark"]);
  });

  it("keeps overlay sources and layers when the basemap style changes", () => {
    const next = preserveOverlayStyle(
      {
        version: 8,
        sources: {
          "ide-overlay-wms": { type: "raster", tiles: ["https://maps.example/wms"], tileSize: 256 },
        },
        layers: [{ id: "ide-overlay-wms", type: "raster", source: "ide-overlay-wms" }],
      },
      {
        version: 8,
        sources: { openmaptiles: { type: "vector", url: "https://tiles.example/planet" } },
        layers: [{ id: "background", type: "background" }],
      },
    );
    expect(next.sources?.["ide-overlay-wms"]).toBeDefined();
    expect(next.layers?.map((layer) => layer.id)).toEqual(["background", "ide-overlay-wms"]);
  });

  it("starts with the layer panel closed on a narrow viewport", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("max-width"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    renderAt("/visor");
    expect(await screen.findByRole("button", { name: messages.openLayerPanel })).toBeInTheDocument();
    expect(screen.queryByText(messages.viewerLayersEmpty)).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: messages.viewerMap })).toBeInTheDocument();
  });

  it("shows an error when the basemap style fails to load", async () => {
    const maplibre = await import("maplibre-gl");
    const MapClass = maplibre.Map as unknown as { failLoad: boolean };
    MapClass.failLoad = true;
    renderAt("/visor");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.viewerMapError);
  });

  it("shows a map error and can retry", async () => {
    const maplibre = await import("maplibre-gl");
    const MapClass = maplibre.Map as unknown as { failConstruct: boolean };
    MapClass.failConstruct = true;
    const user = userEvent.setup();
    renderAt("/visor");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.viewerMapError);
    MapClass.failConstruct = false;
    await user.click(screen.getByRole("button", { name: messages.retry }));
    await vi.waitFor(() => {
      expect(maps).toHaveLength(1);
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("rejects a basemap URL that carries credentials", () => {
    expect(resolveMapStyleUrl("https://user:secret@tiles.example/style.json")).toBeNull();
    expect(resolveMapStyleUrl("https://tiles.openfreemap.org/styles/liberty")).toBe(
      "https://tiles.openfreemap.org/styles/liberty",
    );
  });
});

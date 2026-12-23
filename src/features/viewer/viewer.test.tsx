import { fireEvent, render, screen } from "@testing-library/react";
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
import { geographicExtent, paddedExtent } from "./extent.ts";
import { usableLegendUrl } from "./legend.ts";
import { clearLegendJsonCache } from "./legend-load.ts";
import { preserveOverlayStyle } from "./overlay-style.ts";
import { wmsTileUrl } from "./wms.ts";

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
  emit: (event: string, payload?: unknown) => void;
  center: [number, number];
  zoom: number;
  bearing: number;
  sources: Record<string, { type: string; tiles?: string[]; tileSize?: number }>;
  layers: { id: string; type: string; source: string; paint?: Record<string, number> }[];
  paint: Record<string, Record<string, number>>;
  fitBounds: ReturnType<typeof vi.fn>;
  getCenter: () => { lng: number; lat: number };
  getZoom: () => number;
  getBearing: () => number;
  getPitch: () => number;
  getCanvas: () => {
    clientWidth: number;
    clientHeight: number;
    getBoundingClientRect: () => { left: number; top: number; width: number; height: number };
    dispatch: (type: string, event: Event) => void;
  };
  unproject: (point: [number, number]) => { lng: number; lat: number };
  getSource: (id: string) => { type: string; tiles?: string[]; tileSize?: number } | undefined;
  getLayer: (id: string) => { id: string } | undefined;
  getPaintProperty: (id: string, name: string) => number | undefined;
};

vi.mock("maplibre-gl", () => {
  class Map {
    options: FakeMap["options"];
    handlers = new globalThis.Map<string, (payload?: unknown) => void>();
    addControl = vi.fn();
    resize = vi.fn();
    remove = vi.fn();
    center: [number, number];
    zoom: number;
    bearing = 12;
    pitch = 0;
    sources: FakeMap["sources"] = {};
    canvasListeners = new globalThis.Map<string, Set<(event: Event) => void>>();
    layers: FakeMap["layers"] = [];
    paint: FakeMap["paint"] = {};
    fitBounds = vi.fn();
    loaded = false;
    on = vi.fn((event: string, handler: (payload?: unknown) => void) => {
      this.handlers.set(event, handler);
      if (event === "load" && !Map.failLoad) {
        queueMicrotask(() => {
          this.loaded = true;
          handler();
        });
      }
    });
    once = vi.fn((event: string, handler: (payload?: unknown) => void) => {
      this.handlers.set(event, handler);
    });
    off = vi.fn((event: string) => {
      this.handlers.delete(event);
    });
    setStyle = vi.fn((style: string) => {
      const overlays = this.layers.filter((layer) => layer.id.startsWith("ide-overlay-"));
      const overlaySources = Object.fromEntries(
        Object.entries(this.sources).filter(([id]) => id.startsWith("ide-overlay-")),
      );
      const overlayPaint = Object.fromEntries(
        Object.entries(this.paint).filter(([id]) => id.startsWith("ide-overlay-")),
      );
      this.sources = overlaySources;
      this.layers = overlays;
      this.paint = overlayPaint;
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
      maps.push(this as unknown as FakeMap);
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
    getPitch() {
      return this.pitch;
    }
    getCanvas() {
      return {
        clientWidth: 800,
        clientHeight: 600,
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
        addEventListener: (type: string, handler: (event: Event) => void) => {
          const current = this.canvasListeners.get(type) ?? new Set();
          current.add(handler);
          this.canvasListeners.set(type, current);
        },
        removeEventListener: (type: string, handler: (event: Event) => void) => {
          this.canvasListeners.get(type)?.delete(handler);
        },
        dispatch: (type: string, event: Event) => {
          for (const handler of this.canvasListeners.get(type) ?? []) {
            handler(event);
          }
        },
      };
    }
    unproject(point: [number, number]) {
      return { lng: -58.4 + point[0] / 10000, lat: -34.6 - point[1] / 10000 };
    }
    isStyleLoaded() {
      return this.loaded;
    }
    getStyle() {
      return { sources: this.sources, layers: this.layers };
    }
    getSource(id: string) {
      return this.sources[id];
    }
    getLayer(id: string) {
      return this.layers.find((layer) => layer.id === id);
    }
    addSource(id: string, source: { type: string; tiles?: string[]; tileSize?: number }) {
      if (this.sources[id]) {
        throw new Error("duplicate source");
      }
      this.sources[id] = source;
    }
    addLayer(layer: { id: string; type: string; source: string; paint?: Record<string, number> }) {
      if (this.layers.some((item) => item.id === layer.id)) {
        throw new Error("duplicate layer");
      }
      this.layers.push(layer);
      this.paint[layer.id] = { ...(layer.paint ?? {}) };
    }
    setPaintProperty(id: string, name: string, value: number) {
      const current = this.paint[id] ?? {};
      current[name] = value;
      this.paint[id] = current;
      const layer = this.layers.find((item) => item.id === id);
      if (layer) {
        layer.paint = { ...(layer.paint ?? {}), [name]: value };
      }
    }
    getPaintProperty(id: string, name: string) {
      return this.paint[id]?.[name];
    }
    removeLayer(id: string) {
      this.layers = this.layers.filter((layer) => layer.id !== id);
      delete this.paint[id];
    }
    removeSource(id: string) {
      delete this.sources[id];
    }
    moveLayer(id: string) {
      const layer = this.layers.find((item) => item.id === id);
      if (!layer) {
        return;
      }
      this.layers = this.layers.filter((item) => item.id !== id);
      this.layers.push(layer);
    }
    emit(event: string, payload?: unknown) {
      this.handlers.get(event)?.(payload);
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

const publicLayer = {
  id: 7,
  dataset_id: 4,
  dataset_title: "Manzanas de CABA",
  description: "Manzanas publicadas",
  workspace: "ide",
  layer_name: "manzanas_caba",
  qualified_name: "ide:manzanas_caba",
  wms_url: "http://127.0.0.1:8080/geoserver/ide/wms",
  crs: "EPSG:3857",
  crs_supported: true,
  queryable: true,
  info_formats: ["application/json"],
  legend_url:
    "http://127.0.0.1:8080/geoserver/ide/wms?REQUEST=GetLegendGraphic&VERSION=1.1.1&FORMAT=image%2Fpng&LAYER=ide%3Amanzanas_caba",
  extent: [-58.53, -34.71, -58.33, -34.52],
  extent_crs: "EPSG:4326",
};

function installAnonymousSession(
  catalog: {
    items?: unknown[];
    status?: number;
    body?: unknown;
    featureInfo?: (url: string, init?: RequestInit) => Response | Promise<Response>;
    legendJson?: (url: string) => Response | Promise<Response> | null;
  } = { items: [] },
) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/v1/auth/session")) {
        return jsonResponse({ authenticated: false });
      }
      if (url.includes("GetLegendGraphic") && url.toLowerCase().includes("application")) {
        if (catalog.legendJson) {
          const custom = catalog.legendJson(url);
          if (custom) {
            return custom;
          }
          return new Response("no json", { status: 500 });
        }
        return jsonResponse(defaultLegendJson(url));
      }
      if (url.includes("REQUEST=GetFeatureInfo")) {
        if (init?.signal?.aborted) {
          throw new DOMException("Aborted", "AbortError");
        }
        if (catalog.featureInfo) {
          return catalog.featureInfo(url, init);
        }
        return jsonResponse({ type: "FeatureCollection", features: [] });
      }
      if (url.includes("/api/v1/viewer/layers")) {
        if (catalog.status && catalog.status >= 400) {
          return new Response(
            JSON.stringify(
              catalog.body ?? {
                error: {
                  code: "viewer_wms_unavailable",
                  message: "The map service could not be reached.",
                  request_id: "test",
                },
              },
            ),
            {
            status: catalog.status,
            headers: { "content-type": "application/json" },
          });
        }
        return jsonResponse({ items: catalog.items ?? [] });
      }
      throw new Error(`unexpected ${url}`);
    }),
  );
}

function defaultLegendJson(url: string) {
  if (url.includes("vc_subte_red") || url.includes("subte")) {
    return {
      Legend: [
        {
          layerName: "vc_subte_red",
          rules: [
            {
              name: "rule1",
              title: "Blue Line",
              symbolizers: [{ Line: { stroke: "#0000FF", "stroke-width": 1 } }],
            },
          ],
        },
      ],
    };
  }
  if (url.includes("arbolado")) {
    return {
      Legend: [
        {
          layerName: "arbolado_publico_caba",
          rules: [
            {
              name: "rule1",
              title: "Red Square Point",
              symbolizers: [
                {
                  Point: {
                    size: "6",
                    graphics: [{ mark: "square", fill: "#FF0000", "fill-opacity": "1.0" }],
                  },
                },
              ],
            },
          ],
        },
      ],
    };
  }
  return {
    Legend: [
      {
        layerName: "manzanas_caba",
        rules: [
          {
            name: "rule1",
            title: "Gray Polygon with Black Outline",
            symbolizers: [
              {
                Polygon: {
                  stroke: "#000000",
                  "stroke-width": "1",
                  fill: "#AAAAAA",
                  "fill-opacity": "1.0",
                },
              },
            ],
          },
        ],
      },
    ],
  };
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
    clearLegendJsonCache();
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
    clearLegendJsonCache();
    vi.unstubAllEnvs();
  });

  it("opens the viewer without a session and without the administrative sidebar", async () => {
    renderAt("/visor");
    expect(await screen.findByRole("heading", { name: messages.viewerTitle })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: messages.publicNavigation })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: messages.viewer })).toHaveAttribute("href", "/visor");
    expect(screen.getByRole("heading", { name: messages.viewerLayers })).toBeInTheDocument();
    expect(await screen.findByText(messages.viewerLayersEmpty)).toBeInTheDocument();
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
    expect(await screen.findByText(messages.viewerLayersEmpty)).toBeInTheDocument();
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
    vi.stubEnv("VITE_MAPTILER_KEY", "");
    vi.stubEnv("VITE_MAP_SATELLITE_STYLE_URL", "");
    vi.stubEnv("VITE_MAP_TOPO_STYLE_URL", "");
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
    vi.stubEnv("VITE_MAPTILER_KEY", "");
    vi.stubEnv("VITE_MAP_SATELLITE_STYLE_URL", "");
    vi.stubEnv("VITE_MAP_TOPO_STYLE_URL", "");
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

  it("accepts geographic and mercator extents and rejects invalid ones", () => {
    expect(geographicExtent([-58.53, -34.71, -58.33, -34.52], "EPSG:4326")).toEqual({
      west: -58.53,
      south: -34.71,
      east: -58.33,
      north: -34.52,
    });
    const mercator = geographicExtent([-6515000, -4118000, -6493000, -4092000], "EPSG:3857");
    expect(mercator?.west).toBeLessThan(-58);
    expect(mercator?.east).toBeGreaterThan(mercator?.west ?? 0);
    expect(geographicExtent([-58.53, -34.71, -58.33, -34.52], "EPSG:97433")).toBeNull();
    expect(geographicExtent([-200, -34.71, -58.33, -34.52], "EPSG:4326")).toBeNull();
    expect(geographicExtent(null, "EPSG:4326")).toBeNull();
    const point = paddedExtent({ west: -58.44, south: -34.61, east: -58.44, north: -34.61 });
    expect(point.east - point.west).toBeGreaterThan(0);
    expect(point.north - point.south).toBeGreaterThan(0);
  });

  it("accepts a same-origin legend URL and rejects a foreign one", () => {
    expect(
      usableLegendUrl(
        "http://127.0.0.1:8080/geoserver/ide/wms?REQUEST=GetLegendGraphic&LAYER=ide:manzanas_caba",
        "http://127.0.0.1:8080/geoserver/ide/wms",
      ),
    ).toContain("GetLegendGraphic");
    expect(
      usableLegendUrl(
        "http://127.0.0.1:8080/geoserver/ide/wms?REQUEST=GetLegendGraphic&WIDTH=20&HEIGHT=20&LAYER=manzanas_caba",
        "http://127.0.0.1:8080/geoserver/ide/wms",
      ),
    ).toMatch(/WIDTH=48/);
    expect(
      usableLegendUrl(
        "http://evil.example/legend.png",
        "http://127.0.0.1:8080/geoserver/ide/wms",
      ),
    ).toBeNull();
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

  it("builds a WMS GetMap tile URL without concatenating unsafe parameters", () => {
    const tiles = wmsTileUrl("http://127.0.0.1:8080/geoserver/ide/wms?service=WMS", "ide:manzanas_caba");
    expect(tiles).toContain("SERVICE=WMS");
    expect(tiles).toContain("VERSION=1.1.1");
    expect(tiles).toContain("REQUEST=GetMap");
    expect(tiles).toContain("LAYERS=ide%3Amanzanas_caba");
    expect(tiles).toContain("STYLES=");
    expect(tiles).toContain("FORMAT=image%2Fpng");
    expect(tiles).toContain("TRANSPARENT=true");
    expect(tiles).toContain("SRS=EPSG%3A3857");
    expect(tiles).toContain("WIDTH=256");
    expect(tiles).toContain("HEIGHT=256");
    expect(tiles).toContain("BBOX={bbox-epsg-3857}");
    expect(tiles).not.toContain("user:secret");
    expect(wmsTileUrl("http://user:secret@127.0.0.1:8080/geoserver/ide/wms", "ide:manzanas_caba")).toBeNull();
  });

  it("loads public layers unchecked and toggles one WMS overlay", async () => {
    installAnonymousSession({ items: [publicLayer] });
    const user = userEvent.setup();
    renderAt("/visor");
    const checkbox = await screen.findByRole("checkbox", { name: "Manzanas de CABA" });
    expect(checkbox).not.toBeChecked();
    await vi.waitFor(() => {
      expect(maps[0]?.getSource("ide-overlay-publication-7")).toBeUndefined();
    });
    await user.click(checkbox);
    await vi.waitFor(() => {
      expect(maps[0]?.getSource("ide-overlay-publication-7")?.tiles?.[0]).toContain("REQUEST=GetMap");
    });
    expect(maps[0]?.getLayer("ide-overlay-publication-7")).toBeDefined();
    expect(screen.getByLabelText(messages.viewerLayerLoading)).toBeInTheDocument();
    maps[0]?.emit("sourcedata", {
      sourceId: "ide-overlay-publication-7",
      isSourceLoaded: true,
    });
    await vi.waitFor(() => {
      expect(screen.queryByLabelText(messages.viewerLayerLoading)).not.toBeInTheDocument();
    });
    await user.click(checkbox);
    await vi.waitFor(() => {
      expect(maps[0]?.getSource("ide-overlay-publication-7")).toBeUndefined();
    });
    expect(maps).toHaveLength(1);
  });

  it("keeps an enabled overlay when the basemap and theme change", async () => {
    installAnonymousSession({ items: [publicLayer] });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    await vi.waitFor(() => {
      expect(maps[0]?.getLayer("ide-overlay-publication-7")).toBeDefined();
    });
    await user.click(screen.getByRole("button", { name: messages.activateDark }));
    await vi.waitFor(() => {
      expect(maps[0]?.setStyle).toHaveBeenCalled();
    });
    expect(maps).toHaveLength(1);
    expect(maps[0]?.getSource("ide-overlay-publication-7")).toBeDefined();
    expect(maps[0]?.getLayer("ide-overlay-publication-7")).toBeDefined();
    expect(screen.getByRole("checkbox", { name: "Manzanas de CABA" })).toBeChecked();
  });

  it("opens the layer options modal and keeps tools out of the layer panel", async () => {
    installAnonymousSession({ items: [publicLayer] });
    const user = userEvent.setup();
    renderAt("/visor");
    const optionsButton = await screen.findByRole("button", { name: messages.layerOptions });
    expect(screen.queryByRole("slider", { name: messages.layerOpacity })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: messages.layerOptions })).not.toBeInTheDocument();
    await user.click(optionsButton);
    const dialog = screen.getByRole("dialog", { name: messages.layerOptions });
    expect(dialog).toHaveTextContent("Manzanas de CABA");
    expect(screen.getByRole("slider", { name: messages.layerOpacity })).toHaveValue("100");
    expect(screen.queryByRole("button", { name: messages.layerMoveUp })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.layerZoom })).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: `${messages.layerLegend} Manzanas de CABA` })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.closeLayerOptions }));
    expect(screen.queryByRole("dialog", { name: messages.layerOptions })).not.toBeInTheDocument();
    expect(optionsButton).toHaveFocus();
  });

  it("closes the layer options modal with Escape and a backdrop click", async () => {
    installAnonymousSession({ items: [publicLayer] });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("button", { name: messages.layerOptions }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: messages.layerOptions })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.layerOptions }));
    fireEvent.click(document.querySelector(".modal-backdrop")!);
    expect(screen.queryByRole("dialog", { name: messages.layerOptions })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.layerOptions })).toHaveFocus();
  });

  it("shows legends only for visible layers and handles a load error", async () => {
    const legendRequests: string[] = [];
    installAnonymousSession({
      items: [
        publicLayer,
        {
          ...publicLayer,
          id: 8,
          dataset_title: "Subte",
          qualified_name: "ide:vc_subte_red",
          legend_url:
            "http://127.0.0.1:8080/geoserver/ide/wms?REQUEST=GetLegendGraphic&LAYER=ide%3Avc_subte_red",
        },
        { ...publicLayer, id: 9, dataset_title: "Sin leyenda", legend_url: null },
      ],
      legendJson: (url) => {
        legendRequests.push(url);
        return jsonResponse(defaultLegendJson(url));
      },
    });
    const user = userEvent.setup();
    renderAt("/visor");
    expect(await screen.findByRole("checkbox", { name: "Manzanas de CABA" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.layerLegend })).not.toBeInTheDocument();
    expect(legendRequests).toHaveLength(0);
    await user.click(screen.getByRole("checkbox", { name: "Manzanas de CABA" }));
    await user.click(screen.getByRole("checkbox", { name: "Subte" }));
    await user.click(screen.getByRole("checkbox", { name: "Sin leyenda" }));
    expect(screen.getAllByRole("button", { name: messages.layerLegend })).toHaveLength(2);
    await user.click(screen.getAllByRole("button", { name: messages.layerLegend })[0]!);
    expect(await screen.findByText("Gray Polygon with Black Outline")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: messages.layerLegend })[1]!);
    expect(await screen.findByText("Blue Line")).toBeInTheDocument();
    expect(screen.queryByText("Sin leyenda", { selector: ".layer-legend-rule span" })).not.toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: messages.layerLegend })[0]!);
    expect(screen.queryByText("Gray Polygon with Black Outline")).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Manzanas de CABA" })).toBeChecked();
    expect(legendRequests.every((url) => url.includes("FORMAT=application%2Fjson"))).toBe(true);
    await user.click(screen.getByRole("checkbox", { name: "Subte" }));
    expect(screen.queryByText("Blue Line")).not.toBeInTheDocument();
  });

  it("falls back to the PNG legend when JSON cannot be rendered", async () => {
    installAnonymousSession({
      items: [publicLayer],
      legendJson: () => null,
    });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    await user.click(screen.getByRole("button", { name: messages.layerLegend }));
    const image = await screen.findByRole("img", { name: `${messages.layerLegend} Manzanas de CABA` });
    expect(image).toHaveAttribute("src", expect.stringContaining("WIDTH=48"));
    fireEvent.error(image);
    expect(await screen.findByText(messages.layerLegendError)).toBeInTheDocument();
  });

  it("applies opacity immediately and keeps it after a basemap change", async () => {
    installAnonymousSession({ items: [publicLayer] });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    await vi.waitFor(() => {
      expect(maps[0]?.getPaintProperty("ide-overlay-publication-7", "raster-opacity")).toBe(1);
    });
    await user.click(screen.getByRole("button", { name: messages.layerOptions }));
    fireEvent.change(screen.getByRole("slider", { name: messages.layerOpacity }), {
      target: { value: "40" },
    });
    await vi.waitFor(() => {
      expect(maps[0]?.getPaintProperty("ide-overlay-publication-7", "raster-opacity")).toBe(0.4);
    });
    await user.click(screen.getByRole("button", { name: messages.activateDark }));
    await vi.waitFor(() => {
      expect(maps[0]?.setStyle).toHaveBeenCalled();
    });
    expect(maps[0]?.getPaintProperty("ide-overlay-publication-7", "raster-opacity")).toBe(0.4);
    expect(screen.getByRole("slider", { name: messages.layerOpacity })).toHaveValue("40");
    await user.click(screen.getByRole("button", { name: messages.closeLayerOptions }));
    await user.click(screen.getByRole("button", { name: messages.layerOptions }));
    expect(screen.getByRole("slider", { name: messages.layerOpacity })).toHaveValue("40");
  });

  it("reorders layers on the map and keeps that order after toggling visibility", async () => {
    installAnonymousSession({
      items: [
        publicLayer,
        {
          ...publicLayer,
          id: 8,
          dataset_title: "Subte",
          qualified_name: "ide:vc_subte_red",
          legend_url:
            "http://127.0.0.1:8080/geoserver/ide/wms?REQUEST=GetLegendGraphic&LAYER=ide%3Avc_subte_red",
        },
      ],
    });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    await user.click(screen.getByRole("checkbox", { name: "Subte" }));
    await vi.waitFor(() => {
      expect(maps[0]?.layers.map((layer) => layer.id)).toEqual([
        "ide-overlay-publication-8",
        "ide-overlay-publication-7",
      ]);
    });
    await user.click(screen.getAllByRole("button", { name: messages.layerActions })[0]!);
    await user.click(screen.getByRole("button", { name: messages.layerMoveDown }));
    await vi.waitFor(() => {
      expect(maps[0]?.layers.map((layer) => layer.id)).toEqual([
        "ide-overlay-publication-7",
        "ide-overlay-publication-8",
      ]);
    });
    expect(screen.getAllByRole("checkbox").map((item) => item.parentElement?.textContent)).toEqual([
      "Subte",
      "Manzanas de CABA",
    ]);
    await user.click(screen.getByRole("checkbox", { name: "Subte" }));
    await user.click(screen.getByRole("checkbox", { name: "Subte" }));
    await vi.waitFor(() => {
      expect(maps[0]?.layers.map((layer) => layer.id)).toEqual([
        "ide-overlay-publication-7",
        "ide-overlay-publication-8",
      ]);
    });
    await user.click(screen.getByRole("button", { name: messages.activateDark }));
    await vi.waitFor(() => {
      expect(maps[0]?.setStyle).toHaveBeenCalled();
    });
    expect(maps[0]?.layers.map((layer) => layer.id)).toEqual([
      "ide-overlay-publication-7",
      "ide-overlay-publication-8",
    ]);
  });

  it("zooms to a valid layer extent and reports a missing extent", async () => {
    installAnonymousSession({
      items: [
        publicLayer,
        {
          ...publicLayer,
          id: 8,
          dataset_title: "Subte",
          qualified_name: "ide:vc_subte_red",
          extent: null,
          extent_crs: null,
        },
      ],
    });
    const user = userEvent.setup();
    renderAt("/visor");
    await screen.findAllByRole("button", { name: messages.layerActions });
    await user.click(screen.getAllByRole("button", { name: messages.layerActions })[0]!);
    await user.click(screen.getByRole("button", { name: messages.layerZoom }));
    expect(maps[0]?.fitBounds).toHaveBeenCalledWith(
      [
        [-58.53, -34.71],
        [-58.33, -34.52],
      ],
      expect.objectContaining({ maxZoom: 16 }),
    );
    await user.click(screen.getAllByRole("button", { name: messages.layerActions })[1]!);
    await user.click(screen.getByRole("button", { name: messages.layerZoom }));
    expect(await screen.findByText(messages.layerExtentMissing)).toBeInTheDocument();
  });

  it("transforms a mercator extent before fitting the map", async () => {
    installAnonymousSession({
      items: [
        {
          ...publicLayer,
          extent: [-6515000, -4118000, -6493000, -4092000],
          extent_crs: "EPSG:3857",
        },
      ],
    });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("button", { name: messages.layerActions }));
    await user.click(screen.getByRole("button", { name: messages.layerZoom }));
    const call = maps[0]?.fitBounds.mock.calls[0];
    const bounds = call?.[0] as [[number, number], [number, number]];
    expect(bounds[0][0]).toBeLessThan(-58);
    expect(bounds[0][1]).toBeLessThan(-34);
    expect(bounds[1][0]).toBeGreaterThan(bounds[0][0]);
    expect(bounds[1][1]).toBeGreaterThan(bounds[0][1]);
  });

  it("keeps GetFeatureInfo available after opacity and order changes", async () => {
    const requests: string[] = [];
    installAnonymousSession({
      items: [
        publicLayer,
        { ...publicLayer, id: 8, dataset_title: "Subte", qualified_name: "ide:vc_subte_red" },
      ],
      featureInfo: (url) => {
        requests.push(url);
        return jsonResponse({
          type: "FeatureCollection",
          features: [{ type: "Feature", properties: { nombre: "ok" } }],
        });
      },
    });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    await user.click(screen.getByRole("checkbox", { name: "Subte" }));
    await user.click(screen.getAllByRole("button", { name: messages.layerOptions })[0]!);
    fireEvent.change(screen.getByRole("slider", { name: messages.layerOpacity }), {
      target: { value: "55" },
    });
    await user.click(screen.getByRole("button", { name: messages.closeLayerOptions }));
    await user.click(screen.getAllByRole("button", { name: messages.layerActions })[0]!);
    await user.click(screen.getByRole("button", { name: messages.layerMoveDown }));
    if (maps[0]) {
      maps[0].bearing = 0;
    }
    maps[0]?.emit("contextmenu", contextEvent(120, 80, -58.44, -34.61));
    await user.click(await screen.findByRole("menuitem", { name: messages.viewerMoreInfo }));
    expect(await screen.findByText("ok")).toBeInTheDocument();
    expect(requests).toHaveLength(2);
    expect(requests[0]).toContain("ide%3Avc_subte_red");
    expect(requests[1]).toContain("ide%3Amanzanas_caba");
  });

  it("shows a catalog error and retries without blocking the map", async () => {
    installAnonymousSession({ status: 503 });
    const user = userEvent.setup();
    renderAt("/visor");
    expect(await screen.findByRole("alert")).toHaveTextContent(messages.viewerLayersServiceError);
    expect(await screen.findByRole("region", { name: messages.viewerMap })).toBeInTheDocument();
    installAnonymousSession({ items: [publicLayer] });
    await user.click(screen.getByRole("button", { name: messages.retry }));
    expect(await screen.findByRole("checkbox", { name: "Manzanas de CABA" })).toBeInTheDocument();
  });

  it("keeps the map usable when one layer fails", async () => {
    installAnonymousSession({
      items: [
        publicLayer,
        { ...publicLayer, id: 8, dataset_title: "Subte", qualified_name: "ide:vc_subte_red" },
      ],
    });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    await user.click(screen.getByRole("checkbox", { name: "Subte" }));
    maps[0]?.emit("error", { sourceId: "ide-overlay-publication-7" });
    expect(await screen.findByText(messages.viewerLayerError)).toBeInTheDocument();
    expect(screen.queryByText(messages.viewerMapError)).not.toBeInTheDocument();
    expect(maps[0]?.getLayer("ide-overlay-publication-8")).toBeDefined();
  });

  it("does not duplicate overlays when the catalog is refreshed", async () => {
    installAnonymousSession({ items: [publicLayer] });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    await vi.waitFor(() => {
      expect(maps[0]?.layers.filter((layer) => layer.id === "ide-overlay-publication-7")).toHaveLength(1);
    });
    await user.click(screen.getByRole("button", { name: messages.retryViewerLayers }));
    expect(await screen.findByRole("checkbox", { name: "Manzanas de CABA" })).toBeChecked();
    expect(maps[0]?.layers.filter((layer) => layer.id === "ide-overlay-publication-7")).toHaveLength(1);
  });

  it("opens the context menu on right click and copies latitude then longitude", async () => {
    const user = userEvent.setup();
    renderAt("/visor");
    await vi.waitFor(() => {
      expect(maps).toHaveLength(1);
    });
    maps[0]?.emit("contextmenu", contextEvent(120, 80, -58.4451234567, -34.6159876543));
    expect(await screen.findByRole("menu", { name: messages.viewerContextMenu })).toBeInTheDocument();
    expect(screen.getByText("-34.615987, -58.445123")).toBeInTheDocument();
    expect(screen.queryByText("Latitud")).not.toBeInTheDocument();
    expect(screen.queryByText("Longitud")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${messages.copyCoordinates}. -34.615987, -58.445123. ${messages.coordinatesOrder}`,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.copyCoordinates })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: messages.viewerMoreInfo })).toBeDisabled();
    await user.click(
      screen.getByRole("button", {
        name: `${messages.copyCoordinates}. -34.615987, -58.445123. ${messages.coordinatesOrder}`,
      }),
    );
    expect(await navigator.clipboard.readText()).toBe("-34.6159876543, -58.4451234567");
    expect(await screen.findByText(messages.coordinatesCopied)).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu", { name: messages.viewerContextMenu })).not.toBeInTheDocument();
  });

  it("queries GetFeatureInfo only after Más información and groups features by layer", async () => {
    const requests: string[] = [];
    installAnonymousSession({
      items: [
        publicLayer,
        { ...publicLayer, id: 8, dataset_title: "Subte", qualified_name: "ide:vc_subte_red" },
      ],
      featureInfo: (url) => {
        requests.push(url);
        if (url.includes("vc_subte_red")) {
          return jsonResponse({
            type: "FeatureCollection",
            features: [
              {
                type: "Feature",
                id: "subte.1",
                geometry: { type: "Point", coordinates: [1, 2] },
                properties: { linea: "A", activo: true, geom: "POINT(1 2)" },
              },
            ],
          });
        }
        return jsonResponse({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: { nombre: "188", activo: true, fecha_baja: null },
            },
            {
              type: "Feature",
              properties: { nombre: "023", activo: false, fecha_baja: null },
            },
          ],
        });
      },
    });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    await user.click(screen.getByRole("checkbox", { name: "Subte" }));
    if (maps[0]) {
      maps[0].bearing = 0;
    }
    maps[0]?.emit("contextmenu", contextEvent(200, 140, -58.44, -34.61));
    expect(requests).toEqual([]);
    await user.click(await screen.findByRole("menuitem", { name: messages.viewerMoreInfo }));
    expect(await screen.findByRole("heading", { name: messages.viewerMoreInfo })).toBeInTheDocument();
    expect(await screen.findByText("-34.61, -58.44")).toBeInTheDocument();
    const panel = screen.getByRole("complementary", { name: messages.viewerMoreInfo });
    await user.click(
      screen.getByRole("button", {
        name: `${messages.copyCoordinates}. -34.61, -58.44. ${messages.coordinatesOrder}`,
      }),
    );
    expect(await navigator.clipboard.readText()).toBe("-34.61, -58.44");
    expect(panel).toHaveTextContent("Manzanas de CABA");
    expect(panel).not.toHaveTextContent("Subte");
    expect(screen.getByText(`${messages.viewerEntity} 1 ${messages.viewerOf} 3`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.previousFeature })).toBeDisabled();
    expect(screen.getByText("nombre")).toBeInTheDocument();
    expect(screen.getByText("188")).toBeInTheDocument();
    expect(screen.queryByText("POINT(1 2)")).not.toBeInTheDocument();
    expect(screen.queryByText("linea")).not.toBeInTheDocument();
    expect(requests).toHaveLength(2);
    expect(requests[0]).toContain("REQUEST=GetFeatureInfo");
    expect(requests[0]).toContain("VERSION=1.1.1");
    expect(requests[0]).toContain("SRS=EPSG%3A3857");
    expect(requests[0]).toContain("INFO_FORMAT=application%2Fjson");
    expect(requests[0]).toContain("WIDTH=800");
    expect(requests[0]).toContain("HEIGHT=600");
    expect(requests[0]).toContain("X=200");
    expect(requests[0]).toContain("Y=140");
    expect(requests[0]).toContain("FEATURE_COUNT=10");
    expect(requests[0]).toMatch(/BBOX=/);
    await user.click(screen.getByRole("button", { name: messages.nextFeature }));
    expect(screen.getByText("023")).toBeInTheDocument();
    expect(screen.getByText(`${messages.viewerEntity} 2 ${messages.viewerOf} 3`)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.nextFeature }));
    expect(panel).toHaveTextContent("Subte");
    expect(screen.getByText("linea")).toBeInTheDocument();
    expect(screen.getByText(`${messages.viewerEntity} 3 ${messages.viewerOf} 3`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: messages.nextFeature })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: messages.previousFeature }));
    expect(screen.getByText("023")).toBeInTheDocument();
  });

  it("keeps other layer results when one GetFeatureInfo request fails", async () => {
    installAnonymousSession({
      items: [
        publicLayer,
        { ...publicLayer, id: 8, dataset_title: "Subte", qualified_name: "ide:vc_subte_red" },
      ],
      featureInfo: (url) => {
        if (url.includes("vc_subte_red")) {
          return new Response("<ServiceException>fail</ServiceException>", {
            status: 200,
            headers: { "content-type": "application/xml" },
          });
        }
        return jsonResponse({
          type: "FeatureCollection",
          features: [{ type: "Feature", properties: { nombre: "188" } }],
        });
      },
    });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    await user.click(screen.getByRole("checkbox", { name: "Subte" }));
    if (maps[0]) {
      maps[0].bearing = 0;
    }
    maps[0]?.emit("contextmenu", contextEvent(90, 70, -58.44, -34.61));
    await user.click(await screen.findByRole("menuitem", { name: messages.viewerMoreInfo }));
    expect(await screen.findByText("188")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: messages.viewerMoreInfo })).toHaveTextContent(
      messages.viewerFeatureInfoError,
    );
    expect(screen.queryByText(messages.viewerMapError)).not.toBeInTheDocument();
  });

  it("opens the same menu after a long press and ignores a moving press", async () => {
    renderAt("/visor");
    await vi.waitFor(() => {
      expect(maps).toHaveLength(1);
    });
    const canvas = maps[0]?.getCanvas();
    canvas?.dispatch("touchstart", touchEvent("touchstart", 60, 70));
    canvas?.dispatch("touchmove", touchEvent("touchmove", 90, 110));
    await new Promise((resolve) => window.setTimeout(resolve, 600));
    expect(screen.queryByRole("menu", { name: messages.viewerContextMenu })).not.toBeInTheDocument();
    canvas?.dispatch("touchstart", touchEvent("touchstart", 60, 70));
    expect(await screen.findByRole("menu", { name: messages.viewerContextMenu })).toBeInTheDocument();
  });

  it("replaces the menu on a second right click and keeps Más información disabled for a non-queryable layer", async () => {
    installAnonymousSession({
      items: [{ ...publicLayer, queryable: false }],
    });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    maps[0]?.emit("contextmenu", contextEvent(40, 50, -58.4, -34.6));
    expect(await screen.findByText("-34.6, -58.4")).toBeInTheDocument();
    maps[0]?.emit("contextmenu", contextEvent(80, 90, -58.41, -34.62));
    expect(await screen.findByText("-34.62, -58.41")).toBeInTheDocument();
    expect(screen.queryByText("-34.6, -58.4")).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: messages.viewerMoreInfo })).toBeDisabled();
  });

  it("shows an empty result and closes the menu when the basemap changes", async () => {
    installAnonymousSession({ items: [publicLayer] });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    if (maps[0]) {
      maps[0].bearing = 0;
    }
    maps[0]?.emit("contextmenu", contextEvent(70, 60, -58.44, -34.61));
    await user.click(screen.getByRole("button", { name: messages.basemapControl }));
    expect(screen.queryByRole("menu", { name: messages.viewerContextMenu })).not.toBeInTheDocument();
    maps[0]?.emit("contextmenu", contextEvent(70, 60, -58.44, -34.61));
    await user.click(await screen.findByRole("menuitem", { name: messages.viewerMoreInfo }));
    expect(await screen.findByText(messages.viewerFeatureInfoEmpty)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.activateDark }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByRole("heading", { name: messages.viewerMoreInfo })).toBeInTheDocument();
  });

  it("cancels a previous GetFeatureInfo when a newer query starts", async () => {
    let firstSignal: AbortSignal | undefined;
    let resolveFirst: ((value: Response) => void) | undefined;
    const requests: string[] = [];
    installAnonymousSession({
      items: [publicLayer],
      featureInfo: (url, init) => {
        requests.push(url);
        if (requests.length === 1) {
          firstSignal = init?.signal ?? undefined;
          return new Promise((resolve, reject) => {
            resolveFirst = resolve;
            init?.signal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
          });
        }
        return jsonResponse({
          type: "FeatureCollection",
          features: [{ type: "Feature", properties: { nombre: "nuevo" } }],
        });
      },
    });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    if (maps[0]) {
      maps[0].bearing = 0;
    }
    maps[0]?.emit("contextmenu", contextEvent(40, 50, -58.4, -34.6));
    await user.click(await screen.findByRole("menuitem", { name: messages.viewerMoreInfo }));
    expect(await screen.findByText(messages.viewerFeatureInfoLoading)).toBeInTheDocument();
    maps[0]?.emit("contextmenu", contextEvent(90, 80, -58.41, -34.62));
    await user.click(await screen.findByRole("menuitem", { name: messages.viewerMoreInfo }));
    expect(await screen.findByText("nuevo")).toBeInTheDocument();
    expect(firstSignal?.aborted).toBe(true);
    resolveFirst?.(
      jsonResponse({
        type: "FeatureCollection",
        features: [{ type: "Feature", properties: { nombre: "viejo" } }],
      }),
    );
    expect(screen.queryByText("viejo")).not.toBeInTheDocument();
    expect(requests).toHaveLength(2);
  });

  it("cancels an in-flight query when a visible layer is turned off", async () => {
    let signal: AbortSignal | undefined;
    installAnonymousSession({
      items: [publicLayer],
      featureInfo: (_url, init) => {
        signal = init?.signal ?? undefined;
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        });
      },
    });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    if (maps[0]) {
      maps[0].bearing = 0;
    }
    maps[0]?.emit("contextmenu", contextEvent(55, 65, -58.4, -34.6));
    await user.click(await screen.findByRole("menuitem", { name: messages.viewerMoreInfo }));
    expect(await screen.findByText(messages.viewerFeatureInfoLoading)).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Manzanas de CABA" }));
    expect(signal?.aborted).toBe(true);
    expect(screen.queryByRole("heading", { name: messages.viewerMoreInfo })).not.toBeInTheDocument();
  });

  it("omits navigation for a single feature and resets to the first entity on a new query", async () => {
    let query = 0;
    installAnonymousSession({
      items: [publicLayer],
      featureInfo: () => {
        query += 1;
        if (query === 1) {
          return jsonResponse({
            type: "FeatureCollection",
            features: [{ type: "Feature", properties: { nombre: "solo" } }],
          });
        }
        return jsonResponse({
          type: "FeatureCollection",
          features: [
            { type: "Feature", properties: { nombre: "primera" } },
            { type: "Feature", properties: { nombre: "segunda" } },
          ],
        });
      },
    });
    const user = userEvent.setup();
    renderAt("/visor");
    await user.click(await screen.findByRole("checkbox", { name: "Manzanas de CABA" }));
    if (maps[0]) {
      maps[0].bearing = 0;
    }
    maps[0]?.emit("contextmenu", contextEvent(70, 60, -58.44, -34.61));
    await user.click(await screen.findByRole("menuitem", { name: messages.viewerMoreInfo }));
    expect(await screen.findByText("solo")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: messages.nextFeature })).not.toBeInTheDocument();
    expect(screen.queryByText(`${messages.viewerEntity} 1 ${messages.viewerOf} 1`)).not.toBeInTheDocument();
    maps[0]?.emit("contextmenu", contextEvent(90, 80, -58.41, -34.62));
    await user.click(await screen.findByRole("menuitem", { name: messages.viewerMoreInfo }));
    expect(await screen.findByText("primera")).toBeInTheDocument();
    expect(screen.getByText(`${messages.viewerEntity} 1 ${messages.viewerOf} 2`)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: messages.nextFeature }));
    expect(screen.getByText("segunda")).toBeInTheDocument();
    maps[0]?.emit("contextmenu", contextEvent(100, 90, -58.42, -34.63));
    await user.click(await screen.findByRole("menuitem", { name: messages.viewerMoreInfo }));
    expect(await screen.findByText("primera")).toBeInTheDocument();
    expect(screen.getByText(`${messages.viewerEntity} 1 ${messages.viewerOf} 2`)).toBeInTheDocument();
    expect(screen.queryByText("segunda")).not.toBeInTheDocument();
  });
});

function contextEvent(x: number, y: number, lng: number, lat: number) {
  return {
    point: { x, y },
    lngLat: { lng, lat },
    originalEvent: { preventDefault() {}, clientX: x, clientY: y, button: 2 },
    preventDefault() {},
  };
}

function touchEvent(type: string, x: number, y: number) {
  const event = new Event(type);
  Object.defineProperty(event, "touches", {
    value: [{ clientX: x, clientY: y }],
  });
  return event;
}

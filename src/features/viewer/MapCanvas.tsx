import { useEffect, useRef } from "react";
import { Map } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { text } from "../../i18n/messages.ts";
import { mapLocale } from "./config.ts";
import { addMapControls } from "./map-controls.ts";
import { ensureMapWorker } from "./map-runtime.ts";
import { preserveOverlayStyle } from "./overlay-style.ts";
import {
  publicationIdFromOverlay,
  syncOverlays,
  type MapOverlay,
} from "./overlays.ts";
import type { LayerRuntime } from "./LayerPanel.tsx";
import { lngLatToMercator, type MapQuerySnapshot } from "./feature-info.ts";
import type { GeographicExtent } from "./extent.ts";

export type MapFitTarget = {
  extent: GeographicExtent;
  padding: { top: number; right: number; bottom: number; left: number };
  token: number;
};

export function MapCanvas({
  styleUrl,
  center,
  zoom,
  layoutKey,
  overlays,
  fitTarget,
  onReady,
  onError,
  onStyleStart,
  onStyleError,
  onOverlayStatus,
  onQueryPoint,
  onMapInteract,
}: {
  styleUrl: string;
  center: [number, number];
  zoom: number;
  layoutKey: string;
  overlays: readonly MapOverlay[];
  fitTarget: MapFitTarget | null;
  onReady: () => void;
  onError: () => void;
  onStyleStart: () => void;
  onStyleError: () => void;
  onOverlayStatus: (publicationId: number, status: LayerRuntime) => void;
  onQueryPoint: (snapshot: MapQuerySnapshot) => void;
  onMapInteract: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const styleUrlRef = useRef(styleUrl);
  const appliedStyleRef = useRef(styleUrl);
  const lastGoodStyleRef = useRef(styleUrl);
  const queuedStyleRef = useRef<string | null>(null);
  const swappingRef = useRef(false);
  const startedRef = useRef(false);
  const generationRef = useRef(0);
  const swapStyleRef = useRef<(nextStyle: string) => void>(() => {});
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  const onStyleStartRef = useRef(onStyleStart);
  const onStyleErrorRef = useRef(onStyleError);
  const overlaysRef = useRef(overlays);
  const fitTargetRef = useRef(fitTarget);
  const appliedFitRef = useRef(0);
  const onOverlayStatusRef = useRef(onOverlayStatus);
  const onQueryPointRef = useRef(onQueryPoint);
  const onMapInteractRef = useRef(onMapInteract);

  useEffect(() => {
    styleUrlRef.current = styleUrl;
  }, [styleUrl]);

  useEffect(() => {
    overlaysRef.current = overlays;
  }, [overlays]);

  useEffect(() => {
    fitTargetRef.current = fitTarget;
  }, [fitTarget]);

  useEffect(() => {
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
    onStyleStartRef.current = onStyleStart;
    onStyleErrorRef.current = onStyleError;
    onOverlayStatusRef.current = onOverlayStatus;
    onQueryPointRef.current = onQueryPoint;
    onMapInteractRef.current = onMapInteract;
  }, [onError, onMapInteract, onOverlayStatus, onQueryPoint, onReady, onStyleError, onStyleStart]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    ensureMapWorker();
    let map: Map;
    const initialStyle = styleUrlRef.current;
    try {
      map = new Map({
        container,
        style: initialStyle,
        center,
        zoom,
        interactive: true,
        keyboard: true,
        attributionControl: { compact: false },
        locale: mapLocale(),
      });
    } catch {
      onErrorRef.current();
      return;
    }
    mapRef.current = map;
    appliedStyleRef.current = initialStyle;
    lastGoodStyleRef.current = initialStyle;
    startedRef.current = false;
    swappingRef.current = false;
    queuedStyleRef.current = null;
    addMapControls(map);

    const swapStyle = (nextStyle: string) => {
      const generation = generationRef.current + 1;
      generationRef.current = generation;
      const previousStyle = lastGoodStyleRef.current;
      swappingRef.current = true;
      appliedStyleRef.current = nextStyle;
      onStyleStartRef.current();

      const continueQueue = () => {
        swappingRef.current = false;
        const queued = queuedStyleRef.current;
        queuedStyleRef.current = null;
        if (queued && queued !== appliedStyleRef.current) {
          swapStyle(queued);
        }
      };

      const handleStyleLoad = () => {
        if (generation !== generationRef.current) {
          return;
        }
        map.off("style.load", handleStyleLoad);
        map.off("error", handleSwapError);
        lastGoodStyleRef.current = nextStyle;
        appliedStyleRef.current = nextStyle;
        syncOverlays(map, overlaysRef.current);
        applyFit(map, fitTargetRef.current, appliedFitRef);
        onReadyRef.current();
        continueQueue();
      };
      const handleSwapError = (event?: unknown) => {
        if (generation !== generationRef.current) {
          return;
        }
        if (reportOverlayFailure(event, onOverlayStatusRef.current)) {
          return;
        }
        map.off("style.load", handleStyleLoad);
        map.off("error", handleSwapError);
        onStyleErrorRef.current();
        if (previousStyle === nextStyle) {
          swappingRef.current = false;
          onErrorRef.current();
          return;
        }
        appliedStyleRef.current = previousStyle;
        map.setStyle(previousStyle, { diff: false, transformStyle: preserveOverlayStyle });
        map.once("style.load", () => {
          if (generation !== generationRef.current) {
            return;
          }
          lastGoodStyleRef.current = previousStyle;
          appliedStyleRef.current = previousStyle;
          syncOverlays(map, overlaysRef.current);
          applyFit(map, fitTargetRef.current, appliedFitRef);
          onReadyRef.current();
          continueQueue();
        });
      };

      map.on("style.load", handleStyleLoad);
      map.on("error", handleSwapError);
      map.setStyle(nextStyle, { diff: false, transformStyle: preserveOverlayStyle });
    };
    swapStyleRef.current = swapStyle;

    const handleLoad = () => {
      startedRef.current = true;
      lastGoodStyleRef.current = appliedStyleRef.current;
      syncOverlays(map, overlaysRef.current);
      applyFit(map, fitTargetRef.current, appliedFitRef);
      onReadyRef.current();
      const queued = queuedStyleRef.current;
      queuedStyleRef.current = null;
      if (queued && queued !== appliedStyleRef.current) {
        swapStyle(queued);
      }
    };
    const handleError = (event?: unknown) => {
      if (reportOverlayFailure(event, onOverlayStatusRef.current)) {
        return;
      }
      if (!startedRef.current) {
        onErrorRef.current();
      }
    };
    const handleSourceData = (event: { sourceId?: string; isSourceLoaded?: boolean }) => {
      const publicationId = event.sourceId ? publicationIdFromOverlay(event.sourceId) : null;
      if (publicationId === null || !event.isSourceLoaded) {
        return;
      }
      onOverlayStatusRef.current(publicationId, "ready");
    };
    map.on("load", handleLoad);
    map.on("error", handleError);
    map.on("sourcedata", handleSourceData);
    const interactionEvents = ["dragstart", "zoomstart", "rotatestart", "pitchstart", "movestart"] as const;
    const handleInteract = () => {
      onMapInteractRef.current();
    };
    for (const event of interactionEvents) {
      map.on(event, handleInteract);
    }
    let rightDown: { x: number; y: number } | null = null;
    const handleContextMenu = (event: {
      point?: { x: number; y: number };
      lngLat?: { lng: number; lat: number };
      originalEvent?: MouseEvent;
      preventDefault?: () => void;
    }) => {
      event.preventDefault?.();
      event.originalEvent?.preventDefault();
      const point = event.point;
      const lngLat = event.lngLat;
      if (!point || !lngLat) {
        return;
      }
      if (rightDown && Math.hypot(point.x - rightDown.x, point.y - rightDown.y) > 4) {
        rightDown = null;
        return;
      }
      rightDown = null;
      const snapshot = snapshotFromMap(map, point, lngLat, event.originalEvent);
      if (snapshot) {
        onQueryPointRef.current(snapshot);
      }
    };
    const handleMouseDown = (event: { originalEvent?: MouseEvent; point?: { x: number; y: number } }) => {
      if (event.originalEvent?.button === 2 && event.point) {
        rightDown = { x: event.point.x, y: event.point.y };
      }
    };
    map.on("contextmenu", handleContextMenu);
    map.on("mousedown", handleMouseDown);
    const canvas = map.getCanvas();
    const preventNativeMenu = (event: Event) => {
      event.preventDefault();
    };
    canvas.addEventListener("contextmenu", preventNativeMenu);
    let pressTimer: number | null = null;
    let pressStart: { x: number; y: number; clientX: number; clientY: number } | null = null;
    const clearPress = () => {
      if (pressTimer !== null) {
        window.clearTimeout(pressTimer);
        pressTimer = null;
      }
      pressStart = null;
    };
    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        clearPress();
        return;
      }
      const touch = event.touches[0];
      const rect = canvas.getBoundingClientRect();
      pressStart = {
        x: touch.clientX - rect.left,
        y: touch.clientY - rect.top,
        clientX: touch.clientX,
        clientY: touch.clientY,
      };
      pressTimer = window.setTimeout(() => {
        if (!pressStart) {
          return;
        }
        const lngLat = map.unproject([pressStart.x, pressStart.y]);
        const snapshot = snapshotFromMap(
          map,
          { x: pressStart.x, y: pressStart.y },
          lngLat,
          { clientX: pressStart.clientX, clientY: pressStart.clientY },
        );
        clearPress();
        if (snapshot) {
          onQueryPointRef.current(snapshot);
        }
      }, 550);
    };
    const handleTouchMove = (event: TouchEvent) => {
      if (!pressStart || event.touches.length !== 1) {
        clearPress();
        return;
      }
      const touch = event.touches[0];
      if (Math.hypot(touch.clientX - pressStart.clientX, touch.clientY - pressStart.clientY) > 10) {
        clearPress();
      }
    };
    canvas.addEventListener("touchstart", handleTouchStart, { passive: true });
    canvas.addEventListener("touchmove", handleTouchMove, { passive: true });
    canvas.addEventListener("touchend", clearPress);
    canvas.addEventListener("touchcancel", clearPress);
    const observer =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            map.resize();
          })
        : null;
    observer?.observe(container);
    return () => {
      generationRef.current += 1;
      swapStyleRef.current = () => {};
      observer?.disconnect();
      map.off("load", handleLoad);
      map.off("error", handleError);
      map.off("sourcedata", handleSourceData);
      map.off("contextmenu", handleContextMenu);
      map.off("mousedown", handleMouseDown);
      for (const event of interactionEvents) {
        map.off(event, handleInteract);
      }
      canvas.removeEventListener("contextmenu", preventNativeMenu);
      canvas.removeEventListener("touchstart", handleTouchStart);
      canvas.removeEventListener("touchmove", handleTouchMove);
      canvas.removeEventListener("touchend", clearPress);
      canvas.removeEventListener("touchcancel", clearPress);
      clearPress();
      map.remove();
      mapRef.current = null;
    };
  }, [center, zoom]);

  useEffect(() => {
    if (!mapRef.current || styleUrl === appliedStyleRef.current) {
      return;
    }
    if (!startedRef.current || swappingRef.current) {
      queuedStyleRef.current = styleUrl;
      return;
    }
    swapStyleRef.current(styleUrl);
  }, [styleUrl]);

  useEffect(() => {
    mapRef.current?.resize();
  }, [layoutKey]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !startedRef.current || swappingRef.current) {
      return;
    }
    syncOverlays(map, overlays);
  }, [overlays]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !startedRef.current || swappingRef.current) {
      return;
    }
    applyFit(map, fitTarget, appliedFitRef);
  }, [fitTarget]);

  return <div ref={containerRef} className="map-canvas" role="region" aria-label={text("viewerMap")} />;
}

function reportOverlayFailure(
  event: unknown,
  onOverlayStatus: (publicationId: number, status: LayerRuntime) => void,
): boolean {
  const sourceId = overlaySourceId(event);
  const publicationId = sourceId ? publicationIdFromOverlay(sourceId) : null;
  if (publicationId === null) {
    return false;
  }
  onOverlayStatus(publicationId, "error");
  return true;
}

function snapshotFromMap(
  map: Map,
  point: { x: number; y: number },
  lngLat: { lng: number; lat: number },
  origin?: { clientX?: number; clientY?: number },
): MapQuerySnapshot | null {
  const canvas = map.getCanvas();
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width < 1 || height < 1) {
    return null;
  }
  const bearing = map.getBearing();
  const pitch = map.getPitch();
  const corners = [
    map.unproject([0, 0]),
    map.unproject([width, 0]),
    map.unproject([0, height]),
    map.unproject([width, height]),
  ].map((corner) => lngLatToMercator(corner.lng, corner.lat));
  const xs = corners.map((corner) => corner[0]);
  const ys = corners.map((corner) => corner[1]);
  return {
    lng: lngLat.lng,
    lat: lngLat.lat,
    x: point.x,
    y: point.y,
    width,
    height,
    bearing,
    pitch,
    bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    clientX: origin?.clientX ?? point.x,
    clientY: origin?.clientY ?? point.y,
  };
}

function applyFit(
  map: Map,
  target: MapFitTarget | null,
  appliedFitRef: { current: number },
): void {
  if (!target || target.token === appliedFitRef.current) {
    return;
  }
  appliedFitRef.current = target.token;
  map.fitBounds(
    [
      [target.extent.west, target.extent.south],
      [target.extent.east, target.extent.north],
    ],
    {
      padding: target.padding,
      maxZoom: 16,
      duration: 600,
    },
  );
}

function overlaySourceId(event: unknown): string | null {
  if (!event || typeof event !== "object") {
    return null;
  }
  const sourceId = (event as { sourceId?: unknown }).sourceId;
  return typeof sourceId === "string" ? sourceId : null;
}

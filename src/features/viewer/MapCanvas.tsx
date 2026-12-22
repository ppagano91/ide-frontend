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

export function MapCanvas({
  styleUrl,
  center,
  zoom,
  layoutKey,
  overlays,
  onReady,
  onError,
  onStyleStart,
  onStyleError,
  onOverlayStatus,
}: {
  styleUrl: string;
  center: [number, number];
  zoom: number;
  layoutKey: string;
  overlays: readonly MapOverlay[];
  onReady: () => void;
  onError: () => void;
  onStyleStart: () => void;
  onStyleError: () => void;
  onOverlayStatus: (publicationId: number, status: LayerRuntime) => void;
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
  const onOverlayStatusRef = useRef(onOverlayStatus);

  useEffect(() => {
    styleUrlRef.current = styleUrl;
  }, [styleUrl]);

  useEffect(() => {
    overlaysRef.current = overlays;
  }, [overlays]);

  useEffect(() => {
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
    onStyleStartRef.current = onStyleStart;
    onStyleErrorRef.current = onStyleError;
    onOverlayStatusRef.current = onOverlayStatus;
  }, [onError, onOverlayStatus, onReady, onStyleError, onStyleStart]);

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

function overlaySourceId(event: unknown): string | null {
  if (!event || typeof event !== "object") {
    return null;
  }
  const sourceId = (event as { sourceId?: unknown }).sourceId;
  return typeof sourceId === "string" ? sourceId : null;
}

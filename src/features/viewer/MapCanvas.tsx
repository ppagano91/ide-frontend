import { useEffect, useRef } from "react";
import { Map } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { text } from "../../i18n/messages.ts";
import { mapLocale } from "./config.ts";
import { addMapControls } from "./map-controls.ts";
import { ensureMapWorker } from "./map-runtime.ts";
import { preserveOverlayStyle } from "./overlay-style.ts";

export function MapCanvas({
  styleUrl,
  center,
  zoom,
  layoutKey,
  onReady,
  onError,
  onStyleStart,
  onStyleError,
}: {
  styleUrl: string;
  center: [number, number];
  zoom: number;
  layoutKey: string;
  onReady: () => void;
  onError: () => void;
  onStyleStart: () => void;
  onStyleError: () => void;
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

  useEffect(() => {
    styleUrlRef.current = styleUrl;
  }, [styleUrl]);

  useEffect(() => {
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
    onStyleStartRef.current = onStyleStart;
    onStyleErrorRef.current = onStyleError;
  }, [onError, onReady, onStyleError, onStyleStart]);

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
        onReadyRef.current();
        continueQueue();
      };
      const handleSwapError = () => {
        if (generation !== generationRef.current) {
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
      onReadyRef.current();
      const queued = queuedStyleRef.current;
      queuedStyleRef.current = null;
      if (queued && queued !== appliedStyleRef.current) {
        swapStyle(queued);
      }
    };
    const handleError = () => {
      if (!startedRef.current) {
        onErrorRef.current();
      }
    };
    map.on("load", handleLoad);
    map.on("error", handleError);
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

  return <div ref={containerRef} className="map-canvas" role="region" aria-label={text("viewerMap")} />;
}

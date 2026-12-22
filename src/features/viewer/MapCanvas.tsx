import { useEffect, useRef } from "react";
import { Map } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { text } from "../../i18n/messages.ts";
import { mapLocale } from "./config.ts";
import { addMapControls } from "./map-controls.ts";
import { ensureMapWorker } from "./map-runtime.ts";

export function MapCanvas({
  styleUrl,
  center,
  zoom,
  layoutKey,
  onReady,
  onError,
}: {
  styleUrl: string;
  center: [number, number];
  zoom: number;
  layoutKey: string;
  onReady: () => void;
  onError: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
  }, [onError, onReady]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    ensureMapWorker();
    let map: Map;
    try {
      map = new Map({
        container,
        style: styleUrl,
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
    addMapControls(map);
    let loaded = false;
    const handleLoad = () => {
      loaded = true;
      onReadyRef.current();
    };
    const handleError = () => {
      if (!loaded) {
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
      observer?.disconnect();
      map.off("load", handleLoad);
      map.off("error", handleError);
      map.remove();
      mapRef.current = null;
    };
  }, [center, styleUrl, zoom]);

  useEffect(() => {
    mapRef.current?.resize();
  }, [layoutKey]);

  return <div ref={containerRef} className="map-canvas" role="region" aria-label={text("viewerMap")} />;
}

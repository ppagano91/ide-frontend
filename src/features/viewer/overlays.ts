import type { Map } from "maplibre-gl";
import { OVERLAY_PREFIX } from "./overlay-style.ts";

export type MapOverlay = {
  id: string;
  tiles: string;
  opacity: number;
};

export function overlayId(publicationId: number): string {
  return `${OVERLAY_PREFIX}publication-${publicationId}`;
}

export function publicationIdFromOverlay(sourceId: string): number | null {
  if (!sourceId.startsWith(`${OVERLAY_PREFIX}publication-`)) {
    return null;
  }
  const value = Number(sourceId.slice(`${OVERLAY_PREFIX}publication-`.length));
  return Number.isInteger(value) && value >= 1 ? value : null;
}

export function syncOverlays(map: Map, overlays: readonly MapOverlay[]): void {
  if (!map.isStyleLoaded()) {
    return;
  }
  const desired = new Set(overlays.map((overlay) => overlay.id));
  const style = map.getStyle();
  for (const id of Object.keys(style.sources ?? {})) {
    if (!id.startsWith(OVERLAY_PREFIX) || desired.has(id)) {
      continue;
    }
    if (map.getLayer(id)) {
      map.removeLayer(id);
    }
    if (map.getSource(id)) {
      map.removeSource(id);
    }
  }
  for (const overlay of overlays) {
    const current = map.getSource(overlay.id);
    const currentTiles =
      current && "tiles" in current && Array.isArray(current.tiles) ? current.tiles[0] : undefined;
    if (current && currentTiles !== undefined && currentTiles !== overlay.tiles) {
      if (map.getLayer(overlay.id)) {
        map.removeLayer(overlay.id);
      }
      map.removeSource(overlay.id);
    }
    if (!map.getSource(overlay.id)) {
      map.addSource(overlay.id, {
        type: "raster",
        tiles: [overlay.tiles],
        tileSize: 256,
      });
    }
    if (!map.getLayer(overlay.id)) {
      map.addLayer({
        id: overlay.id,
        type: "raster",
        source: overlay.id,
        paint: { "raster-opacity": overlay.opacity },
      });
    }
    if (map.getLayer(overlay.id)) {
      map.setPaintProperty(overlay.id, "raster-opacity", overlay.opacity);
    }
  }
  for (const overlay of overlays) {
    if (map.getLayer(overlay.id)) {
      map.moveLayer(overlay.id);
    }
  }
}

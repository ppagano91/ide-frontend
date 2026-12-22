import type { StyleSpecification } from "maplibre-gl";

export const OVERLAY_PREFIX = "ide-overlay-";

export function preserveOverlayStyle(
  previous: StyleSpecification | undefined,
  next: StyleSpecification,
): StyleSpecification {
  if (!previous) {
    return next;
  }
  const overlaySources = Object.fromEntries(
    Object.entries(previous.sources ?? {}).filter(([id]) => id.startsWith(OVERLAY_PREFIX)),
  );
  const overlayLayers = (previous.layers ?? []).filter((layer) => layer.id.startsWith(OVERLAY_PREFIX));
  return {
    ...next,
    sources: {
      ...next.sources,
      ...overlaySources,
    },
    layers: [...(next.layers ?? []), ...overlayLayers],
  };
}

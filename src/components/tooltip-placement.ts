export type Box = {
  top: number;
  left: number;
  width: number;
  height: number;
};

export type Viewport = {
  width: number;
  height: number;
};

const margin = 8;
const gap = 6;

export function placeTooltip(anchor: Box, tooltip: Box, viewport: Viewport): { top: number; left: number } {
  const above = anchor.top - tooltip.height - gap;
  const below = anchor.top + anchor.height + gap;
  let top = above;
  if (above < margin) {
    const belowFits = below + tooltip.height <= viewport.height - margin;
    top = belowFits ? below : Math.max(margin, viewport.height - tooltip.height - margin);
  }

  const centered = anchor.left + anchor.width / 2 - tooltip.width / 2;
  const maxLeft = Math.max(margin, viewport.width - tooltip.width - margin);
  const left = Math.min(Math.max(centered, margin), maxLeft);
  return { top, left };
}

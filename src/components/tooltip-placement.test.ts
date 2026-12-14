import { describe, expect, it } from "vitest";
import { placeTooltip } from "./tooltip-placement.ts";

const viewport = { width: 800, height: 600 };
const tooltip = { top: 0, left: 0, width: 120, height: 28 };

describe("tooltip placement", () => {
  it("places the tooltip above a control that has room", () => {
    const placed = placeTooltip({ top: 200, left: 300, width: 40, height: 40 }, tooltip, viewport);
    expect(placed.top).toBe(166);
    expect(placed.left).toBe(260);
  });

  it("moves the tooltip below a control at the top edge", () => {
    const placed = placeTooltip({ top: 4, left: 300, width: 40, height: 40 }, tooltip, viewport);
    expect(placed.top).toBe(50);
    expect(placed.left).toBe(260);
  });

  it("keeps the tooltip inside the right and left edges", () => {
    const right = placeTooltip({ top: 200, left: 770, width: 40, height: 40 }, tooltip, viewport);
    const left = placeTooltip({ top: 200, left: 0, width: 40, height: 40 }, tooltip, viewport);
    expect(right.left).toBe(672);
    expect(left.left).toBe(8);
    expect(right.left + tooltip.width).toBeLessThanOrEqual(viewport.width - 8);
  });
});

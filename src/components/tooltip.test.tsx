import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { IconButton } from "./IconButton.tsx";
import { placeTooltip } from "./tooltip-placement.ts";

const originalRect = HTMLElement.prototype.getBoundingClientRect;

afterEach(() => {
  HTMLElement.prototype.getBoundingClientRect = originalRect;
});

describe("tooltip layer", () => {
  it("shows a complete tooltip below a control at the top edge and hides it afterwards", async () => {
    HTMLElement.prototype.getBoundingClientRect = function () {
      if (this.getAttribute("role") === "tooltip") {
        return rect(0, 0, 140, 28);
      }
      return rect(2, 760, 40, 40);
    };
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 800 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 600 });
    const user = userEvent.setup();
    render(
      <IconButton label="Cerrar sesión">
        <span>x</span>
      </IconButton>,
    );
    const button = screen.getByRole("button", { name: "Cerrar sesión" });
    await user.hover(button);
    const tooltip = screen.getByRole("tooltip", { hidden: true });
    expect(tooltip).toHaveTextContent("Cerrar sesión");
    expect(tooltip).toHaveStyle({ pointerEvents: "none" });
    const placed = placeTooltip(
      { top: 2, left: 760, width: 40, height: 40 },
      { top: 0, left: 0, width: 140, height: 28 },
      { width: 800, height: 600 },
    );
    expect(tooltip).toHaveStyle({ top: `${placed.top}px`, left: `${placed.left}px` });
    expect(placed.top).toBeGreaterThanOrEqual(8);
    expect(placed.left + 140).toBeLessThanOrEqual(792);
    await user.unhover(button);
    expect(screen.queryByRole("tooltip", { hidden: true })).not.toBeInTheDocument();
  });
});

function rect(top: number, left: number, width: number, height: number): DOMRect {
  return {
    top,
    left,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON() {
      return {};
    },
  };
}

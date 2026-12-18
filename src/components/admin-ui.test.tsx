import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

function zIndex(stylesheet: string, selector: string): number {
  const escaped = selector.replace(".", "\\.");
  const block = stylesheet.match(new RegExp(`${escaped}\\s*\\{[^}]*\\}`));
  const value = block?.[0].match(/z-index:\s*(\d+)/);
  return Number(value?.[1] ?? "0");
}

describe("administrative layout styles", () => {
  it("keeps shared theme tokens and contains wide content inside the page", () => {
    const stylesheet = readFileSync(join(root, "src/styles/global.css"), "utf8");
    expect(stylesheet).toContain("[data-theme=\"dark\"]");
    expect(stylesheet).toContain("--ok-bg");
    expect(stylesheet).toContain("--danger-bg");
    expect(stylesheet).toContain(".admin-content");
    expect(stylesheet).toContain("max-width: 1440px");
    expect(stylesheet).toContain("margin-inline: auto");
    expect(stylesheet).toContain(".row-actions");
    expect(stylesheet).toContain("flex-wrap: nowrap");
    expect(stylesheet).toContain(".side-panel");
    expect(stylesheet).toContain(".side-panel > .panel-close");
    expect(stylesheet).not.toContain("padding: 24px 72px 24px 24px");
    expect(stylesheet).toContain(".side-panel .field");
    expect(stylesheet).toContain(".schema-list");
    expect(stylesheet).toContain(".filter-bar");
    expect(stylesheet).toContain("grid-template-columns: 1fr");
    expect(stylesheet).toContain(".toast-viewport");
    expect(stylesheet).toContain(".label-chip");
    expect(stylesheet).toContain(".check-row");
    expect(zIndex(stylesheet, ".toast-viewport")).toBeGreaterThan(zIndex(stylesheet, ".side-panel"));
    expect(zIndex(stylesheet, ".tooltip")).toBeGreaterThan(zIndex(stylesheet, ".side-panel"));
    expect(stylesheet).toContain("position: fixed");
    expect(stylesheet).toContain(".modal-backdrop");
    expect(stylesheet).toContain(".table-wrap");
    expect(stylesheet).toContain("overflow-x: auto");
  });
});

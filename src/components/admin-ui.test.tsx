import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");

describe("administrative layout styles", () => {
  it("keeps shared theme tokens and contains wide content inside the page", () => {
    const stylesheet = readFileSync(join(root, "src/styles/global.css"), "utf8");
    expect(stylesheet).toContain("[data-theme=\"dark\"]");
    expect(stylesheet).toContain("--ok-bg");
    expect(stylesheet).toContain("--danger-bg");
    expect(stylesheet).toContain(".admin-content");
    expect(stylesheet).toContain("max-width: 1440px");
    expect(stylesheet).toContain(".filter-bar");
    expect(stylesheet).toContain("grid-template-columns: 1fr");
    expect(stylesheet).toContain(".toast-viewport");
    expect(stylesheet).toContain("position: fixed");
    expect(stylesheet).toContain(".modal-backdrop");
    expect(stylesheet).toContain(".table-wrap");
    expect(stylesheet).toContain("overflow-x: auto");
  });
});

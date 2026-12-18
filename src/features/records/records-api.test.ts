import { describe, expect, it } from "vitest";
import type { ResourceColumn } from "../resources/catalog-api.ts";
import {
  columnHeading,
  compileFilters,
  operatorsFor,
  parseRecordPage,
  presentCell,
  recordsPath,
  type FilterDraft,
} from "./records-api.ts";

function column(overrides: Partial<ResourceColumn> = {}): ResourceColumn {
  return {
    name: "nombre",
    dataType: "text",
    ordinal: 1,
    nullable: true,
    defaultValue: null,
    generated: false,
    identity: null,
    inPrimaryKey: false,
    inForeignKey: false,
    geometry: null,
    displayNames: { es: "Nombre", en: "Name" },
    displayOrder: 1,
    isVisible: true,
    isEditable: false,
    isRequired: null,
    isPrimaryGeometry: false,
    structurallyEditable: true,
    configured: true,
    ...overrides,
  };
}

describe("record query contract", () => {
  it("uses the Spanish label and keeps the stored name when Spanish is absent", () => {
    expect(columnHeading({ es: "Nombre", en: "Name" }, "nombre")).toBe("Nombre");
    expect(columnHeading({ en: "Name" }, "nombre")).toBe("nombre");
    expect(columnHeading(null, "codigo")).toBe("codigo");
  });

  it("offers only operators that match the column type", () => {
    expect(operatorsFor(column({ geometry: { name: "geom", storage: "geometry", geometryType: "POINT", srid: null, dimensions: 2 } }))).toEqual([]);
    expect(operatorsFor(column({ dataType: "boolean" }))).toEqual(["eq", "ne", "is_null"]);
    expect(operatorsFor(column({ dataType: "jsonb" }))).toEqual(["is_null"]);
    expect(operatorsFor(column())).toContain("contains");
    expect(operatorsFor(column({ dataType: "integer" }))).not.toContain("contains");
  });

  it("builds an AND filter list and rejects an incomplete row", () => {
    const columns = [column(), column({ name: "codigo", dataType: "integer", displayNames: null })];
    const rows: FilterDraft[] = [
      { id: "a", column: "nombre", operator: "contains", value: "Parque" },
      { id: "b", column: "codigo", operator: "eq", value: "10" },
      { id: "c", column: "codigo", operator: "is_null", value: "false" },
    ];
    const compiled = compileFilters(rows, columns);
    expect(compiled).toEqual({
      ok: true,
      filters: [
        { column: "nombre", operator: "contains", value: "Parque" },
        { column: "codigo", operator: "eq", value: 10 },
        { column: "codigo", operator: "is_null", value: false },
      ],
    });
    expect(compileFilters([{ id: "a", column: "nombre", operator: "eq", value: "  " }], columns)).toEqual({
      ok: false,
      problems: { a: "filterValueRequired" },
    });
  });

  it("serializes pagination, order and filters without a write method", () => {
    const path = recordsPath(15, {
      limit: 20,
      offset: 40,
      sortBy: "nombre",
      sortOrder: "desc",
      filters: [{ column: "nombre", operator: "contains", value: "Parque" }],
    });
    const url = new URL(path, "http://127.0.0.1");
    expect(url.pathname).toBe("/api/v1/data-resources/15/records");
    expect(url.searchParams.get("limit")).toBe("20");
    expect(url.searchParams.get("offset")).toBe("40");
    expect(url.searchParams.get("sort_by")).toBe("nombre");
    expect(url.searchParams.get("sort_order")).toBe("desc");
    expect(JSON.parse(url.searchParams.get("filters") ?? "[]")).toEqual([
      { column: "nombre", operator: "contains", value: "Parque" },
    ]);
  });

  it("reads rows as values and presents nulls, dates, JSON and geometry", () => {
    const page = parseRecordPage({
      items: [{ values: [{ column: "nombre", value: null }, { column: "geom", value: { srid: null, geojson: { type: "Point" } } }] }],
      columns: [
        {
          name: "nombre",
          ordinal: 1,
          display_order: null,
          display_names: null,
          is_primary_geometry: false,
          geometry_srid: null,
        },
      ],
      limit: 20,
      offset: 0,
      total: 1,
      pagination_stable: false,
    });
    expect(page.items[0]?.values[0]?.value).toBeNull();
    expect(page.paginationStable).toBe(false);
    expect(presentCell(null, { geometry: false, dataType: "text" })).toEqual({ kind: "null" });
    expect(presentCell(false, { geometry: false, dataType: "boolean" })).toEqual({ kind: "boolean", value: false });
    expect(presentCell("2026-12-16", { geometry: false, dataType: "date" })).toEqual({
      kind: "text",
      value: "16/12/2026",
    });
    expect(presentCell({ a: 1 }, { geometry: false, dataType: "jsonb" })).toEqual({ kind: "json", value: { a: 1 } });
    expect(presentCell({ srid: 4326, geojson: { type: "Point" } }, { geometry: true, dataType: "geometry" })).toMatchObject({
      kind: "geometry",
      srid: 4326,
      omitted: false,
    });
    expect(presentCell({ srid: null, geojson: { type: "Point" } }, { geometry: true, dataType: "geometry" })).toMatchObject({
      kind: "geometry",
      srid: null,
    });
    expect(
      presentCell({ srid: 3857, geojson: null, omitted: "too_large" }, { geometry: true, dataType: "geometry" }),
    ).toMatchObject({ kind: "geometry", srid: 3857, omitted: true });
    expect(() => parseRecordPage([{ nombre: "Parque" }])).toThrow();
  });
});

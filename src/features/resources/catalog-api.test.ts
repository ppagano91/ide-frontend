import { describe, expect, it } from "vitest";
import {
  clearDisplaySridBody,
  columnPatch,
  displaySridChange,
  parseColumnPage,
  parseRegisteredResource,
  type ColumnDraft,
  type ResourceColumn,
} from "./catalog-api.ts";

function column(overrides: Partial<ResourceColumn> = {}): ResourceColumn {
  return {
    name: "name",
    dataType: "text",
    ordinal: 2,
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

function draft(column: ResourceColumn, overrides: Partial<ColumnDraft> = {}): ColumnDraft {
  return {
    displayNames: { ...(column.displayNames ?? {}) },
    displayOrder: column.displayOrder === null ? "" : String(column.displayOrder),
    isVisible: column.isVisible,
    isEditable: column.isEditable,
    isRequired: column.isRequired === null ? "unset" : column.isRequired ? "true" : "false",
    isPrimaryGeometry: column.isPrimaryGeometry,
    ...overrides,
  };
}

describe("registered resource parsers", () => {
  it("drops fields that are not part of the catalog contract", () => {
    const resource = parseRegisteredResource({
      id: 15,
      source_id: 7,
      schema_name: "gis",
      object_name: "parcelas",
      object_type: "TABLE",
      display_srid: null,
      is_active: false,
      validation_status: "VALID",
      last_checked_at: "2026-12-11T12:00:00Z",
      last_verified_at: "2026-12-11T12:00:00Z",
      created_at: "2026-12-11T12:00:00Z",
      updated_at: "2026-12-11T12:00:00Z",
      password: "stored-secret",
    });
    expect(resource.isActive).toBe(false);
    expect(resource.displaySrid).toBeNull();
    expect(resource).not.toHaveProperty("password");
  });

  it("reads a column without a primary key or geometry", () => {
    const page = parseColumnPage({
      resource_id: 15,
      object_type: "VIEW",
      display_srid: null,
      columns: [
        {
          name: "titulo",
          data_type: "text",
          ordinal: 1,
          nullable: true,
          default_value: null,
          generated: false,
          identity: null,
          in_primary_key: false,
          in_foreign_key: false,
          geometry: null,
          display_names: null,
          display_order: null,
          is_visible: true,
          is_editable: false,
          is_required: null,
          is_primary_geometry: false,
          structurally_editable: false,
          configured: false,
          password: "stored-secret",
        },
      ],
    });
    const item = page.columns[0];
    if (!item) {
      throw new Error("missing column");
    }
    expect(item.inPrimaryKey).toBe(false);
    expect(item.geometry).toBeNull();
    expect(item.displayNames).toBeNull();
    expect(item).not.toHaveProperty("password");
  });
});

describe("column patch", () => {
  const current = column();

  it("omits properties that did not change", () => {
    expect(columnPatch(current, draft(current), [current])).toEqual({ ok: true, body: null });
  });

  it("sends only visibility", () => {
    expect(columnPatch(current, draft(current, { isVisible: false }), [current])).toEqual({
      ok: true,
      body: { is_visible: false },
    });
  });

  it("removes one translation and can clear every label", () => {
    expect(
      columnPatch(current, draft(current, { displayNames: { es: "Nombre" } }), [current]),
    ).toEqual({ ok: true, body: { display_names: { en: null } } });
    expect(columnPatch(current, draft(current, { displayNames: {} }), [current])).toEqual({
      ok: true,
      body: { display_names: null },
    });
  });

  it("sends a new order and clears it with null", () => {
    expect(columnPatch(current, draft(current, { displayOrder: "4" }), [current])).toEqual({
      ok: true,
      body: { display_order: 4 },
    });
    expect(columnPatch(current, draft(current, { displayOrder: "" }), [current])).toEqual({
      ok: true,
      body: { display_order: null },
    });
    expect(columnPatch(current, draft(current, { displayOrder: "10000" }), [current])).toEqual({
      ok: true,
      body: { display_order: 10000 },
    });
    for (const displayOrder of ["0", "10001", "1.5", "-1", "01"]) {
      expect(columnPatch(current, draft(current, { displayOrder }), [current])).toEqual({
        ok: false,
        problem: "displayOrderInvalid",
      });
    }
  });

  it("sends editability and a form requirement together", () => {
    expect(
      columnPatch(current, draft(current, { isEditable: true, isRequired: "true" }), [current]),
    ).toEqual({
      ok: true,
      body: { is_editable: true, is_required: true },
    });
  });

  it("rejects a second primary geometry and a non spatial column", () => {
    const geom = column({
      name: "geom",
      geometry: { name: "geom", storage: "geometry", geometryType: "Point", srid: 4326, dimensions: 2 },
    });
    const primary = column({ name: "otra", isPrimaryGeometry: true, geometry: geom.geometry });
    expect(columnPatch(geom, draft(geom, { isPrimaryGeometry: true }), [geom, primary])).toEqual({
      ok: false,
      problem: "primaryGeometryConflict",
    });
    expect(columnPatch(current, draft(current, { isPrimaryGeometry: true }), [current])).toEqual({
      ok: false,
      problem: "geometryNotSpatial",
    });
  });
});

describe("display srid", () => {
  it("changes and clears the preference without treating an empty value as null", () => {
    expect(displaySridChange(null, "4326")).toEqual({ ok: true, body: { display_srid: 4326 } });
    expect(displaySridChange(4326, "4326")).toEqual({ ok: true, body: null });
    expect(displaySridChange(null, "0")).toEqual({ ok: false, problem: "displaySridInvalid" });
    expect(clearDisplaySridBody(4326)).toEqual({ display_srid: null });
    expect(clearDisplaySridBody(null)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { parseNamePage, parseRelationDetail, parseRelationPage } from "./api.ts";

describe("discovery responses", () => {
  it("reads schema names and relations", () => {
    expect(parseNamePage({ items: ["gis"], limit: 50, offset: 0, total: 1 }).items).toEqual(["gis"]);
    expect(
      parseRelationPage({
        items: [{ schema_name: "gis", object_name: "parcelas", object_type: "TABLE" }],
        limit: 50,
        offset: 0,
        total: 1,
      }).items[0],
    ).toEqual({ schemaName: "gis", objectName: "parcelas", objectType: "TABLE" });
  });

  it("keeps a missing key and a missing geometry as empty", () => {
    const detail = parseRelationDetail({
      schema_name: "gis",
      object_name: "notas",
      object_type: "VIEW",
      columns: [{ name: "titulo", data_type: "text", nullable: true, ordinal: 1 }],
      primary_key: null,
      foreign_keys: [],
      geometries: [],
      password: "stored-secret",
    });
    expect(detail.primaryKey).toBeNull();
    expect(detail.geometries).toEqual([]);
    expect(detail.columns[0]?.name).toBe("titulo");
    expect(JSON.stringify(detail)).not.toContain("stored-secret");
  });

  it("reads geometry type and SRID when the catalog provides them", () => {
    const detail = parseRelationDetail({
      schema_name: "gis",
      object_name: "parcelas",
      object_type: "TABLE",
      columns: [{ name: "geom", data_type: "geometry", nullable: false, ordinal: 1 }],
      primary_key: { name: "parcelas_pkey", columns: ["id"] },
      foreign_keys: [
        {
          name: "parcelas_barrio_fkey",
          columns: ["barrio_id"],
          referenced_schema: "gis",
          referenced_table: "barrios",
          referenced_columns: ["id"],
        },
      ],
      geometries: [
        {
          name: "geom",
          storage: "geometry",
          geometry_type: "Point",
          srid: 4326,
          dimensions: 2,
        },
        {
          name: "area",
          storage: "geometry",
          geometry_type: null,
          srid: null,
          dimensions: null,
        },
      ],
    });
    expect(detail.primaryKey?.columns).toEqual(["id"]);
    expect(detail.geometries[0]).toMatchObject({ geometryType: "Point", srid: 4326 });
    expect(detail.geometries[1]).toMatchObject({ geometryType: null, srid: null });
    expect(detail.foreignKeys[0]?.referencedTable).toBe("barrios");
  });
});

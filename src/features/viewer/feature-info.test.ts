import { describe, expect, it } from "vitest";
import {
  featureInfoUrl,
  flattenQueryResults,
  formatCoordinateCopy,
  formatCoordinateDisplay,
  parseFeatureCollection,
  viewIsQueryable,
  type LayerQueryResult,
  type MapQuerySnapshot,
} from "./feature-info.ts";

const snapshot: MapQuerySnapshot = {
  lng: -58.445,
  lat: -34.615,
  x: 120,
  y: 80,
  width: 800,
  height: 600,
  bearing: 0,
  pitch: 0,
  bbox: [-6510000, -4115000, -6495000, -4100000],
  clientX: 120,
  clientY: 80,
};

describe("feature info", () => {
  it("builds a WMS 1.1.1 GetFeatureInfo URL from the map snapshot", () => {
    const url = featureInfoUrl("http://127.0.0.1:8080/geoserver/ide/wms", "ide:manzanas_caba", snapshot);
    expect(url).toContain("SERVICE=WMS");
    expect(url).toContain("VERSION=1.1.1");
    expect(url).toContain("REQUEST=GetFeatureInfo");
    expect(url).toContain("LAYERS=ide%3Amanzanas_caba");
    expect(url).toContain("QUERY_LAYERS=ide%3Amanzanas_caba");
    expect(url).toContain("SRS=EPSG%3A3857");
    expect(url).toContain("BBOX=-6510000%2C-4115000%2C-6495000%2C-4100000");
    expect(url).toContain("WIDTH=800");
    expect(url).toContain("HEIGHT=600");
    expect(url).toContain("X=120");
    expect(url).toContain("Y=80");
    expect(url).toContain("INFO_FORMAT=application%2Fjson");
    expect(url).toContain("FEATURE_COUNT=10");
    expect(url).toContain("BUFFER=8");
    expect(url).not.toContain("-34.615");
  });

  it("rejects a rotated view and omits geometry attributes", () => {
    expect(viewIsQueryable(12, 0)).toBe(false);
    expect(featureInfoUrl("http://127.0.0.1:8080/geoserver/ide/wms", "ide:manzanas_caba", {
      ...snapshot,
      bearing: 12,
    })).toBeNull();
    const features = parseFeatureCollection(
      JSON.stringify({
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: [1, 2] },
            properties: { nombre: "188", activo: true, fecha_baja: null, geom: "POINT(1 2)" },
          },
        ],
      }),
    );
    expect(features[0]?.attributes.map((item) => item.name)).toEqual(["nombre", "activo", "fecha_baja"]);
  });

  it("shows at most six decimals and copies the original coordinates", () => {
    expect(formatCoordinateDisplay(-34.6159876543)).toBe("-34.615987");
    expect(formatCoordinateDisplay(-34.615)).toBe("-34.615");
    expect(formatCoordinateCopy(-34.6159876543, -58.4451234567)).toBe(
      `${String(-34.6159876543)}, ${String(-58.4451234567)}`,
    );
  });

  it("flattens features in catalog order and GeoServer order", () => {
    const results: LayerQueryResult[] = [
      {
        publicationId: 7,
        datasetTitle: "Manzanas de CABA",
        error: null,
        features: [
          { id: null, attributes: [{ name: "nombre", value: "188" }] },
          { id: null, attributes: [{ name: "nombre", value: "023" }] },
        ],
      },
      {
        publicationId: 8,
        datasetTitle: "Subte",
        error: "No se pudo consultar la información.",
        features: [],
      },
      {
        publicationId: 9,
        datasetTitle: "Arbolado",
        error: null,
        features: [{ id: null, attributes: [{ name: "especie", value: "jacaranda" }] }],
      },
    ];
    expect(flattenQueryResults(results).map((item) => item.feature.attributes[0]?.value)).toEqual([
      "188",
      "023",
      "jacaranda",
    ]);
  });
});

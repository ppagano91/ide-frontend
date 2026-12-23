import { describe, expect, it } from "vitest";
import { legendJsonUrl, usableGraphicUrl, usableLegendUrl } from "./legend.ts";
import { parseLegendJson } from "./legend-json.ts";

const wms = "http://127.0.0.1:8080/geoserver/ide/wms";

const pointLegend = {
  Legend: [
    {
      layerName: "arbolado_publico_caba",
      title: "arbolado_publico",
      rules: [
        {
          name: "rule1",
          title: "Red Square Point",
          symbolizers: [
            {
              Point: {
                url: "http://127.0.0.1:8080/geoserver/kml/icon/point?0.0.0=",
                size: "6",
                opacity: "1.0",
                rotation: "0.0",
                graphics: [{ mark: "square", fill: "#FF0000", "fill-opacity": "1.0" }],
              },
            },
          ],
        },
      ],
    },
  ],
};

describe("legend json", () => {
  it("builds a same-origin JSON legend URL from GetLegendGraphic", () => {
    const png = usableLegendUrl(
      "http://127.0.0.1:8080/geoserver/ide/wms?REQUEST=GetLegendGraphic&FORMAT=image/png&LAYER=ide:manzanas_caba",
      wms,
    );
    expect(png).toMatch(/WIDTH=48/);
    expect(legendJsonUrl(png ?? "", wms)).toContain("FORMAT=application%2Fjson");
    expect(legendJsonUrl(png ?? "", wms)).not.toContain("WIDTH=48");
    expect(usableGraphicUrl("http://127.0.0.1:8080/geoserver/kml/icon/point?0.0.0=", wms)).toContain(
      "/geoserver/kml/icon/point",
    );
    expect(usableGraphicUrl("http://evil.example/icon.png", wms)).toBeNull();
  });

  it("parses point, line and polygon rules from the GeoServer JSON format", () => {
    expect(parseLegendJson(pointLegend, wms)?.rules[0]?.symbolizers[0]).toMatchObject({
      kind: "point",
      graphics: [{ kind: "mark", mark: "square", fill: "#FF0000" }],
    });
    expect(
      parseLegendJson(
        {
          Legend: [
            {
              layerName: "manzanas_caba",
              rules: [
                {
                  title: "Gray Polygon with Black Outline",
                  symbolizers: [
                    {
                      Polygon: {
                        stroke: "#000000",
                        "stroke-width": "1",
                        fill: "#AAAAAA",
                        "fill-opacity": "1.0",
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
        wms,
      )?.rules[0]?.symbolizers[0],
    ).toMatchObject({ kind: "polygon", fill: "#AAAAAA", stroke: "#000000" });
    expect(
      parseLegendJson(
        {
          Legend: [
            {
              rules: [
                {
                  title: "< 2M",
                  symbolizers: [{ Polygon: { fill: "#4DFF4D", "fill-opacity": "0.7" } }],
                },
                {
                  title: "2M - 4M",
                  symbolizers: [{ Polygon: { fill: "#FF4D4D", "fill-opacity": "0.7" } }],
                },
                {
                  title: "Blue Line",
                  symbolizers: [{ Line: { stroke: "#0000FF", "stroke-width": 1 } }],
                },
              ],
            },
          ],
        },
        wms,
      )?.rules,
    ).toHaveLength(3);
  });

  it("accepts a validated external graphic and rejects unsupported legends", () => {
    expect(
      parseLegendJson(
        {
          Legend: [
            {
              rules: [
                {
                  title: "Icon",
                  symbolizers: [
                    {
                      Point: {
                        size: "16",
                        graphics: [
                          {
                            url: "http://127.0.0.1:8080/geoserver/styles/icon.png",
                            format: "image/png",
                          },
                        ],
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
        wms,
      )?.rules[0]?.symbolizers[0],
    ).toMatchObject({
      kind: "point",
      graphics: [{ kind: "image", url: "http://127.0.0.1:8080/geoserver/styles/icon.png" }],
    });
    expect(
      parseLegendJson(
        {
          Legend: [
            {
              rules: [
                {
                  symbolizers: [
                    {
                      Point: {
                        graphics: [{ url: "http://evil.example/icon.png" }],
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
        wms,
      ),
    ).toBeNull();
    expect(
      parseLegendJson(
        {
          Legend: [
            {
              rules: [
                {
                  symbolizers: [{ Raster: { opacity: "1.0" } }],
                },
              ],
            },
          ],
        },
        wms,
      ),
    ).toBeNull();
    expect(
      parseLegendJson(
        {
          Legend: [
            {
              rules: [
                {
                  symbolizers: [{ Text: { label: "[STATE_ABBR]" } }],
                },
              ],
            },
          ],
        },
        wms,
      ),
    ).toBeNull();
  });
});

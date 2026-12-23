import { isRecord } from "../../services/api/json.ts";
import { usableGraphicUrl } from "./legend.ts";

const MARKS = new Set([
  "square",
  "circle",
  "triangle",
  "star",
  "cross",
  "x",
  "hline",
  "vline",
  "slash",
  "backslash",
]);

export type LegendMarkName =
  | "square"
  | "circle"
  | "triangle"
  | "star"
  | "cross"
  | "x"
  | "hline"
  | "vline"
  | "slash"
  | "backslash";

export type LegendGraphic =
  | {
      kind: "mark";
      mark: LegendMarkName;
      fill: string | null;
      fillOpacity: number;
      stroke: string | null;
      strokeWidth: number;
      strokeOpacity: number;
    }
  | { kind: "image"; url: string };

export type LegendSymbolizer =
  | {
      kind: "point";
      graphics: LegendGraphic[];
      size: number;
      opacity: number;
      rotation: number;
    }
  | {
      kind: "line";
      stroke: string | null;
      strokeWidth: number;
      strokeOpacity: number;
      dasharray: string | null;
      graphicStroke: LegendGraphic[] | null;
    }
  | {
      kind: "polygon";
      fill: string | null;
      fillOpacity: number;
      stroke: string | null;
      strokeWidth: number;
      strokeOpacity: number;
      graphicFill: LegendGraphic[] | null;
      graphicStroke: LegendGraphic[] | null;
    };

export type LegendRule = {
  name: string | null;
  title: string | null;
  symbolizers: LegendSymbolizer[];
};

export type ParsedLegend = {
  layerName: string | null;
  title: string | null;
  rules: LegendRule[];
};

export function parseLegendJson(payload: unknown, wmsUrl: string): ParsedLegend | null {
  if (!isRecord(payload) || !Array.isArray(payload.Legend) || payload.Legend.length === 0) {
    return null;
  }
  const first = payload.Legend[0];
  if (!isRecord(first) || !Array.isArray(first.rules) || first.rules.length === 0) {
    return null;
  }
  const rules: LegendRule[] = [];
  for (const rule of first.rules) {
    const parsed = parseRule(rule, wmsUrl);
    if (!parsed) {
      return null;
    }
    rules.push(parsed);
  }
  return {
    layerName: asText(first.layerName),
    title: asText(first.title),
    rules,
  };
}

function parseRule(value: unknown, wmsUrl: string): LegendRule | null {
  if (!isRecord(value) || !Array.isArray(value.symbolizers) || value.symbolizers.length === 0) {
    return null;
  }
  const symbolizers: LegendSymbolizer[] = [];
  for (const symbolizer of value.symbolizers) {
    const parsed = parseSymbolizer(symbolizer, wmsUrl);
    if (!parsed) {
      return null;
    }
    symbolizers.push(parsed);
  }
  return {
    name: asText(value.name),
    title: asText(value.title),
    symbolizers,
  };
}

function parseSymbolizer(value: unknown, wmsUrl: string): LegendSymbolizer | null {
  if (!isRecord(value)) {
    return null;
  }
  if ("Point" in value) {
    return parsePoint(value.Point, wmsUrl);
  }
  if ("Line" in value) {
    return parseLine(value.Line, wmsUrl);
  }
  if ("Polygon" in value) {
    return parsePolygon(value.Polygon, wmsUrl);
  }
  return null;
}

function parsePoint(value: unknown, wmsUrl: string): LegendSymbolizer | null {
  if (!isRecord(value) || hasVendorOptions(value) || hasExpression(value)) {
    return null;
  }
  const graphics = parseGraphics(value.graphics, wmsUrl);
  if (!graphics) {
    const icon = typeof value.url === "string" ? usableGraphicUrl(value.url, wmsUrl) : null;
    if (!icon) {
      return null;
    }
    return {
      kind: "point",
      graphics: [{ kind: "image", url: icon }],
      size: asPositive(value.size) ?? 16,
      opacity: asOpacity(value.opacity) ?? 1,
      rotation: asNumber(value.rotation) ?? 0,
    };
  }
  return {
    kind: "point",
    graphics,
    size: asPositive(value.size) ?? 16,
    opacity: asOpacity(value.opacity) ?? 1,
    rotation: asNumber(value.rotation) ?? 0,
  };
}

function parseLine(value: unknown, wmsUrl: string): LegendSymbolizer | null {
  if (!isRecord(value) || hasVendorOptions(value) || hasExpression(value)) {
    return null;
  }
  const graphicStroke = parseGraphicGroup(value["graphic-stroke"], wmsUrl);
  if (value["graphic-stroke"] !== undefined && !graphicStroke) {
    return null;
  }
  const stroke = asColor(value.stroke);
  if (value.stroke !== undefined && stroke === null) {
    return null;
  }
  if (!stroke && !graphicStroke) {
    return null;
  }
  return {
    kind: "line",
    stroke,
    strokeWidth: asPositive(value["stroke-width"]) ?? 1,
    strokeOpacity: asOpacity(value["stroke-opacity"]) ?? 1,
    dasharray: asDasharray(value["stroke-dasharray"]),
    graphicStroke,
  };
}

function parsePolygon(value: unknown, wmsUrl: string): LegendSymbolizer | null {
  if (!isRecord(value) || hasVendorOptions(value) || hasExpression(value)) {
    return null;
  }
  const graphicFill = parseGraphicGroup(value["graphic-fill"], wmsUrl);
  const graphicStroke = parseGraphicGroup(value["graphic-stroke"], wmsUrl);
  if (value["graphic-fill"] !== undefined && !graphicFill) {
    return null;
  }
  if (value["graphic-stroke"] !== undefined && !graphicStroke) {
    return null;
  }
  const fill = asColor(value.fill);
  const stroke = asColor(value.stroke);
  if (value.fill !== undefined && fill === null) {
    return null;
  }
  if (value.stroke !== undefined && stroke === null) {
    return null;
  }
  if (!fill && !stroke && !graphicFill && !graphicStroke) {
    return null;
  }
  return {
    kind: "polygon",
    fill,
    fillOpacity: asOpacity(value["fill-opacity"]) ?? 1,
    stroke,
    strokeWidth: asPositive(value["stroke-width"]) ?? 1,
    strokeOpacity: asOpacity(value["stroke-opacity"]) ?? 1,
    graphicFill,
    graphicStroke,
  };
}

function parseGraphicGroup(value: unknown, wmsUrl: string): LegendGraphic[] | null {
  if (value === undefined) {
    return null;
  }
  if (!isRecord(value) || hasVendorOptions(value) || hasExpression(value)) {
    return null;
  }
  return parseGraphics(value.graphics, wmsUrl);
}

function parseGraphics(value: unknown, wmsUrl: string): LegendGraphic[] | null {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }
  const graphics: LegendGraphic[] = [];
  for (const item of value) {
    const parsed = parseGraphic(item, wmsUrl);
    if (!parsed) {
      return null;
    }
    graphics.push(parsed);
  }
  return graphics;
}

function parseGraphic(value: unknown, wmsUrl: string): LegendGraphic | null {
  if (!isRecord(value) || hasVendorOptions(value) || hasExpression(value)) {
    return null;
  }
  if (typeof value.mark === "string") {
    const mark = value.mark.trim().toLowerCase();
    if (!MARKS.has(mark)) {
      return null;
    }
    const fill = asColor(value.fill);
    const stroke = asColor(value.stroke);
    if (value.fill !== undefined && fill === null) {
      return null;
    }
    if (value.stroke !== undefined && stroke === null) {
      return null;
    }
    return {
      kind: "mark",
      mark: mark as LegendMarkName,
      fill,
      fillOpacity: asOpacity(value["fill-opacity"]) ?? 1,
      stroke,
      strokeWidth: asPositive(value["stroke-width"]) ?? 1,
      strokeOpacity: asOpacity(value["stroke-opacity"]) ?? 1,
    };
  }
  if (typeof value.url === "string") {
    const url = usableGraphicUrl(value.url, wmsUrl);
    return url ? { kind: "image", url } : null;
  }
  return null;
}

function hasVendorOptions(value: Record<string, unknown>): boolean {
  return value["vendor-options"] !== undefined;
}

function hasExpression(value: Record<string, unknown>): boolean {
  return Object.values(value).some((item) => typeof item === "string" && item.includes("["));
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function asPositive(value: unknown): number | null {
  const parsed = asNumber(value);
  return parsed !== null && parsed > 0 ? parsed : null;
}

function asOpacity(value: unknown): number | null {
  const parsed = asNumber(value);
  if (parsed === null || parsed < 0 || parsed > 1) {
    return null;
  }
  return parsed;
}

function asColor(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const color = value.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(color) ? color : null;
}

function asDasharray(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }
  return /^[0-9.\s,]+$/.test(value.trim()) ? value.trim() : null;
}

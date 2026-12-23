import { isRecord } from "../../services/api/json.ts";
import { usableWmsUrl, VIEWER_CRS } from "./wms.ts";

export const FEATURE_COUNT = 10;
export const FEATURE_COUNT_MAX = 20;
export const QUERY_BUFFER = 8;
export const INFO_FORMAT_JSON = "application/json";

const GEOMETRY_KEYS = new Set([
  "geometry",
  "geom",
  "the_geom",
  "wkb_geometry",
  "wkt",
  "geojson",
  "geometry_name",
]);

export type MapQuerySnapshot = {
  lng: number;
  lat: number;
  x: number;
  y: number;
  width: number;
  height: number;
  bearing: number;
  pitch: number;
  bbox: [number, number, number, number] | null;
  clientX: number;
  clientY: number;
};

export type FeatureAttribute = {
  name: string;
  value: string;
};

export type QueriedFeature = {
  id: string | null;
  attributes: FeatureAttribute[];
};

export type LayerQueryResult = {
  publicationId: number;
  datasetTitle: string;
  features: QueriedFeature[];
  error: string | null;
};

export function lngLatToMercator(lng: number, lat: number): [number, number] {
  const limited = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const x = (lng * 20037508.342789244) / 180;
  const y = Math.log(Math.tan(((90 + limited) * Math.PI) / 360)) * (20037508.342789244 / Math.PI);
  return [x, y];
}

export function viewIsQueryable(bearing: number, pitch: number): boolean {
  return Math.abs(bearing) < 0.5 && Math.abs(pitch) < 0.5;
}

export function featureInfoUrl(
  wmsUrl: string,
  qualifiedName: string,
  snapshot: MapQuerySnapshot,
  featureCount = FEATURE_COUNT,
): string | null {
  const base = usableWmsUrl(wmsUrl);
  const layer = qualifiedName.trim();
  if (!base || layer === "" || snapshot.bbox === null) {
    return null;
  }
  if (!viewIsQueryable(snapshot.bearing, snapshot.pitch)) {
    return null;
  }
  const count = Math.max(1, Math.min(FEATURE_COUNT_MAX, Math.trunc(featureCount)));
  const x = clampPixel(snapshot.x, snapshot.width);
  const y = clampPixel(snapshot.y, snapshot.height);
  const params = new URLSearchParams({
    SERVICE: "WMS",
    VERSION: "1.1.1",
    REQUEST: "GetFeatureInfo",
    LAYERS: layer,
    QUERY_LAYERS: layer,
    STYLES: "",
    SRS: VIEWER_CRS,
    BBOX: snapshot.bbox.join(","),
    WIDTH: String(snapshot.width),
    HEIGHT: String(snapshot.height),
    X: String(x),
    Y: String(y),
    INFO_FORMAT: INFO_FORMAT_JSON,
    FEATURE_COUNT: String(count),
    BUFFER: String(QUERY_BUFFER),
  });
  return `${base}?${params.toString()}`;
}

export async function queryFeatureInfo(
  url: string,
  signal: AbortSignal,
): Promise<QueriedFeature[]> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal,
    });
  } catch (error) {
    if (isAbort(error)) {
      throw error;
    }
    throw new FeatureInfoError("network");
  }
  const text = await response.text();
  if (!response.ok) {
    throw new FeatureInfoError(response.status === 0 ? "network" : "http");
  }
  if (text.includes("ServiceException")) {
    throw new FeatureInfoError("service");
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json") && !text.trim().startsWith("{")) {
    throw new FeatureInfoError("format");
  }
  return parseFeatureCollection(text);
}

export class FeatureInfoError extends Error {
  readonly kind: "network" | "http" | "service" | "format" | "invalid";

  constructor(kind: FeatureInfoError["kind"]) {
    super(kind);
    this.name = "FeatureInfoError";
    this.kind = kind;
  }
}

export function parseFeatureCollection(text: string): QueriedFeature[] {
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw new FeatureInfoError("invalid");
  }
  if (!isRecord(payload) || !Array.isArray(payload.features)) {
    throw new FeatureInfoError("invalid");
  }
  return payload.features.map(parseFeature);
}

function parseFeature(value: unknown): QueriedFeature {
  if (!isRecord(value)) {
    throw new FeatureInfoError("invalid");
  }
  const properties = isRecord(value.properties) ? value.properties : {};
  const attributes: FeatureAttribute[] = [];
  for (const [name, raw] of Object.entries(properties)) {
    if (GEOMETRY_KEYS.has(name) || isGeometryValue(raw)) {
      continue;
    }
    attributes.push({ name, value: formatAttribute(raw) });
  }
  return {
    id: typeof value.id === "string" || typeof value.id === "number" ? String(value.id) : null,
    attributes,
  };
}

function formatAttribute(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value === "string") {
    return value;
  }
  return JSON.stringify(value);
}

function isGeometryValue(value: unknown): boolean {
  return isRecord(value) && typeof value.type === "string" && "coordinates" in value;
}

function clampPixel(value: number, size: number): number {
  if (size <= 1) {
    return 0;
  }
  return Math.max(0, Math.min(size - 1, Math.round(value)));
}

function isAbort(error: unknown): boolean {
  return (error instanceof DOMException || error instanceof Error) && error.name === "AbortError";
}

export function formatCoordinateDisplay(value: number): string {
  if (!Number.isFinite(value)) {
    return "";
  }
  const raw = String(value);
  const match = /^(-?\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match) {
    return raw;
  }
  const decimals = match[2] ?? "";
  if (decimals.length <= 6) {
    return raw;
  }
  return `${match[1]}.${decimals.slice(0, 6)}`;
}

export function formatCoordinateCopy(lat: number, lng: number): string {
  return `${String(lat)}, ${String(lng)}`;
}

export type IndexedFeature = {
  publicationId: number;
  datasetTitle: string;
  feature: QueriedFeature;
};

export function flattenQueryResults(results: readonly LayerQueryResult[]): IndexedFeature[] {
  const items: IndexedFeature[] = [];
  for (const layer of results) {
    for (const feature of layer.features) {
      items.push({
        publicationId: layer.publicationId,
        datasetTitle: layer.datasetTitle,
        feature,
      });
    }
  }
  return items;
}

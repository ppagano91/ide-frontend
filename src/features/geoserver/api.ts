import { invalidResponse } from "../../services/api/errors.ts";
import { isRecord } from "../../services/api/json.ts";

export const GEOSERVER_PAGE_SIZE = 20;

export type GeoserverInstance = {
  id: number;
  name: string;
  baseUrl: string;
  username: string | null;
  isActive: boolean;
  availabilityStatus: string;
  lastCheckedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type GeoserverPage = {
  items: GeoserverInstance[];
  limit: number;
  offset: number;
  total: number;
};

export type GeoserverVerify = {
  reachable: true;
  authenticated: true;
  version: string | null;
};

export function geoserverPath(offset: number, limit = GEOSERVER_PAGE_SIZE): string {
  return `/api/v1/geoserver/instances?limit=${limit}&offset=${offset}`;
}

export function geoserverInstancePath(id: number): string {
  return `/api/v1/geoserver/instances/${id}`;
}

export type GeoserverAccess = {
  webUrl: string | null;
  ogcApiStatus: string;
  apiUrl: string | null;
  documentationUrl: string | null;
  openapiUrl: string | null;
};

export function geoserverAccessPath(id: number): string {
  return `/api/v1/geoserver/instances/${id}/access`;
}

export function parseGeoserverAccess(value: unknown): GeoserverAccess {
  if (!isRecord(value)) {
    throw invalidResponse();
  }
  if ("password" in value || "credential_reference" in value) {
    throw invalidResponse();
  }
  return {
    webUrl: optionalText(value.web_url),
    ogcApiStatus: requiredText(value.ogc_api_status),
    apiUrl: optionalText(value.api_url),
    documentationUrl: optionalText(value.documentation_url),
    openapiUrl: optionalText(value.openapi_url),
  };
}

function optionalText(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return requiredText(value);
}

export function parseGeoserver(value: unknown): GeoserverInstance {
  if (!isRecord(value)) {
    throw invalidResponse();
  }
  if ("password" in value || "credential_reference" in value) {
    throw invalidResponse();
  }
  return {
    id: requiredId(value.id),
    name: requiredText(value.name),
    baseUrl: requiredText(value.base_url),
    username: value.username === null ? null : requiredText(value.username),
    isActive: requiredBoolean(value.is_active),
    availabilityStatus: requiredText(value.availability_status),
    lastCheckedAt: value.last_checked_at === null ? null : requiredText(value.last_checked_at),
    createdAt: requiredText(value.created_at),
    updatedAt: requiredText(value.updated_at),
  };
}

export function parseGeoserverPage(value: unknown): GeoserverPage {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw invalidResponse();
  }
  return {
    items: value.items.map((item) => parseGeoserver(item)),
    limit: requiredCount(value.limit),
    offset: requiredCount(value.offset),
    total: requiredCount(value.total),
  };
}

export function parseGeoserverVerify(value: unknown): GeoserverVerify {
  if (!isRecord(value) || value.reachable !== true || value.authenticated !== true) {
    throw invalidResponse();
  }
  const version = value.version;
  if (version !== null && (typeof version !== "string" || version === "")) {
    throw invalidResponse();
  }
  return { reachable: true, authenticated: true, version };
}

export function parseWorkspaces(value: unknown): string[] {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw invalidResponse();
  }
  return value.items.map((item) => requiredText(item));
}

function requiredId(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw invalidResponse();
  }
  return value;
}

function requiredCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw invalidResponse();
  }
  return value;
}

function requiredText(value: unknown): string {
  if (typeof value !== "string" || value === "") {
    throw invalidResponse();
  }
  return value;
}

function requiredBoolean(value: unknown): boolean {
  if (typeof value !== "boolean") {
    throw invalidResponse();
  }
  return value;
}

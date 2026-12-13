import { invalidResponse } from "../../services/api/errors.ts";
import { isRecord } from "../../services/api/json.ts";

export const CONNECTIONS_PAGE_SIZE = 20;

export type DataSource = {
  id: number;
  name: string;
  host: string;
  port: number;
  databaseName: string;
  username: string;
  credentialReference: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type DataSourcePage = {
  items: DataSource[];
  limit: number;
  offset: number;
  total: number;
};

export type ConnectivityReport = {
  reachable: true;
  serverVersion: string;
  postgisAvailable: boolean;
};

export function dataSourcesPath(offset: number, limit = CONNECTIONS_PAGE_SIZE): string {
  return `/api/v1/data-sources?limit=${limit}&offset=${offset}`;
}

export function dataSourcePath(id: number): string {
  return `/api/v1/data-sources/${id}`;
}

export function parseDataSource(value: unknown): DataSource {
  if (!isRecord(value)) {
    throw invalidResponse();
  }
  const reference = value.credential_reference;
  const source: DataSource = {
    id: requiredId(value.id),
    name: requiredText(value.name),
    host: requiredText(value.host),
    port: requiredPort(value.port),
    databaseName: requiredText(value.database_name),
    username: requiredText(value.username),
    credentialReference: reference === null ? null : requiredText(reference),
    isActive: requiredBoolean(value.is_active),
    createdAt: requiredText(value.created_at),
    updatedAt: requiredText(value.updated_at),
  };
  return source;
}

export function parseDataSourcePage(value: unknown): DataSourcePage {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw invalidResponse();
  }
  return {
    items: value.items.map((item) => parseDataSource(item)),
    limit: requiredCount(value.limit),
    offset: requiredCount(value.offset),
    total: requiredCount(value.total),
  };
}

export function parseConnectivity(value: unknown): ConnectivityReport {
  if (!isRecord(value) || value.reachable !== true || typeof value.postgis_available !== "boolean") {
    throw invalidResponse();
  }
  return {
    reachable: true,
    serverVersion: requiredText(value.server_version),
    postgisAvailable: value.postgis_available,
  };
}

function requiredId(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw invalidResponse();
  }
  return value;
}

function requiredPort(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 65535) {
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

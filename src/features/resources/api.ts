import { invalidResponse } from "../../services/api/errors.ts";
import { isRecord } from "../../services/api/json.ts";
import type { MessageKey } from "../../i18n/messages.ts";

export const DISCOVERY_PAGE_SIZE = 50;

export type NamePage = {
  items: string[];
  limit: number;
  offset: number;
  total: number;
};

export type DiscoveredRelation = {
  schemaName: string;
  objectName: string;
  objectType: string;
};

export type RelationPage = {
  items: DiscoveredRelation[];
  limit: number;
  offset: number;
  total: number;
};

export type ColumnInfo = {
  name: string;
  dataType: string;
  nullable: boolean;
  ordinal: number;
};

export type KeyInfo = {
  name: string;
  columns: string[];
};

export type ForeignKeyInfo = {
  name: string;
  columns: string[];
  referencedSchema: string;
  referencedTable: string;
  referencedColumns: string[];
};

export type GeometryInfo = {
  name: string;
  storage: string;
  geometryType: string | null;
  srid: number | null;
  dimensions: number | null;
};

export type RelationDetail = {
  schemaName: string;
  objectName: string;
  objectType: string;
  columns: ColumnInfo[];
  primaryKey: KeyInfo | null;
  foreignKeys: ForeignKeyInfo[];
  geometries: GeometryInfo[];
};

export function discoveredSchemasPath(sourceId: number, offset: number): string {
  return `/api/v1/data-sources/${sourceId}/schemas?limit=${DISCOVERY_PAGE_SIZE}&offset=${offset}`;
}

export function discoveredRelationsPath(sourceId: number, schemaName: string, offset: number): string {
  const schema = encodeURIComponent(schemaName);
  return `/api/v1/data-sources/${sourceId}/resources?schema_name=${schema}&limit=${DISCOVERY_PAGE_SIZE}&offset=${offset}`;
}

export function discoveredRelationPath(sourceId: number, schemaName: string, objectName: string): string {
  return `/api/v1/data-sources/${sourceId}/resources/${encodeURIComponent(schemaName)}/${encodeURIComponent(objectName)}`;
}

export function objectTypeLabel(objectType: string): MessageKey | null {
  if (objectType === "TABLE") {
    return "objectTypeTable";
  }
  if (objectType === "VIEW") {
    return "objectTypeView";
  }
  if (objectType === "MATERIALIZED_VIEW") {
    return "objectTypeMaterialized";
  }
  return null;
}

export function parseNamePage(value: unknown): NamePage {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw invalidResponse();
  }
  return {
    items: value.items.map((item) => {
      if (typeof item !== "string" || item === "") {
        throw invalidResponse();
      }
      return item;
    }),
    limit: requiredCount(value.limit),
    offset: requiredCount(value.offset),
    total: requiredCount(value.total),
  };
}

export function parseRelationPage(value: unknown): RelationPage {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw invalidResponse();
  }
  return {
    items: value.items.map(parseRelation),
    limit: requiredCount(value.limit),
    offset: requiredCount(value.offset),
    total: requiredCount(value.total),
  };
}

export function parseRelationDetail(value: unknown): RelationDetail {
  if (!isRecord(value)) {
    throw invalidResponse();
  }
  const relation = parseRelation(value);
  if (!Array.isArray(value.columns) || !Array.isArray(value.foreign_keys) || !Array.isArray(value.geometries)) {
    throw invalidResponse();
  }
  return {
    ...relation,
    columns: value.columns.map(parseColumn),
    primaryKey: value.primary_key === null ? null : parseKey(value.primary_key),
    foreignKeys: value.foreign_keys.map(parseForeignKey),
    geometries: value.geometries.map(parseGeometry),
  };
}

function parseRelation(value: unknown): DiscoveredRelation {
  if (!isRecord(value)) {
    throw invalidResponse();
  }
  return {
    schemaName: requiredText(value.schema_name),
    objectName: requiredText(value.object_name),
    objectType: requiredText(value.object_type),
  };
}

function parseColumn(value: unknown): ColumnInfo {
  if (!isRecord(value) || typeof value.nullable !== "boolean") {
    throw invalidResponse();
  }
  return {
    name: requiredText(value.name),
    dataType: requiredText(value.data_type),
    nullable: value.nullable,
    ordinal: requiredCount(value.ordinal),
  };
}

function parseKey(value: unknown): KeyInfo {
  if (!isRecord(value) || !Array.isArray(value.columns)) {
    throw invalidResponse();
  }
  return {
    name: requiredText(value.name),
    columns: value.columns.map((column) => {
      if (typeof column !== "string" || column === "") {
        throw invalidResponse();
      }
      return column;
    }),
  };
}

function parseForeignKey(value: unknown): ForeignKeyInfo {
  const key = parseKey(value);
  if (!isRecord(value) || !Array.isArray(value.referenced_columns)) {
    throw invalidResponse();
  }
  return {
    ...key,
    referencedSchema: requiredText(value.referenced_schema),
    referencedTable: requiredText(value.referenced_table),
    referencedColumns: value.referenced_columns.map((column) => {
      if (typeof column !== "string" || column === "") {
        throw invalidResponse();
      }
      return column;
    }),
  };
}

function parseGeometry(value: unknown): GeometryInfo {
  if (!isRecord(value)) {
    throw invalidResponse();
  }
  return {
    name: requiredText(value.name),
    storage: requiredText(value.storage),
    geometryType: optionalText(value.geometry_type),
    srid: optionalCount(value.srid),
    dimensions: optionalCount(value.dimensions),
  };
}

function requiredText(value: unknown): string {
  if (typeof value !== "string" || value === "") {
    throw invalidResponse();
  }
  return value;
}

function optionalText(value: unknown): string | null {
  if (value === null) {
    return null;
  }
  return requiredText(value);
}

function requiredCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw invalidResponse();
  }
  return value;
}

function optionalCount(value: unknown): number | null {
  if (value === null) {
    return null;
  }
  return requiredCount(value);
}

import { formatTimestamp } from "../../i18n/format.ts";
import type { MessageKey } from "../../i18n/messages.ts";
import { invalidResponse } from "../../services/api/errors.ts";
import { isRecord } from "../../services/api/json.ts";
import type { ResourceColumn } from "../resources/catalog-api.ts";

export const RECORD_LIMITS = [20, 50, 100] as const;
export const DEFAULT_RECORD_LIMIT = 20;
export const MAX_FILTERS = 20;

const IDENTIFIER = /^[a-z_][a-z0-9_]{0,62}$/;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const NUMBER_TYPE =
  /^(smallint|integer|bigint|numeric|decimal|real|double precision|float4|float8|int2|int4|int8)(\(\d+(,\d+)?\))?$/;
const UNORDERABLE = new Set(["json", "jsonb", "xml", "bytea"]);

export const FILTER_OPERATORS = ["eq", "ne", "gt", "gte", "lt", "lte", "is_null", "contains"] as const;

export type FilterOperator = (typeof FILTER_OPERATORS)[number];

export type SortOrder = "asc" | "desc";

export type RecordQuery = {
  limit: number;
  offset: number;
  sortBy: string | null;
  sortOrder: SortOrder;
  filters: RecordFilter[];
};

export type RecordFilter = {
  column: string;
  operator: FilterOperator;
  value: string | number | boolean;
};

export type FilterDraft = {
  id: string;
  column: string;
  operator: FilterOperator;
  value: string;
};

export type RecordColumnView = {
  name: string;
  ordinal: number;
  displayOrder: number | null;
  displayNames: Record<string, string> | null;
  isPrimaryGeometry: boolean;
  geometrySrid: number | null;
};

export type RecordCell = {
  column: string;
  value: unknown;
};

export type RecordRow = {
  values: RecordCell[];
};

export type RecordPage = {
  items: RecordRow[];
  columns: RecordColumnView[];
  limit: number;
  offset: number;
  total: number;
  paginationStable: boolean;
};

export type CellView =
  | { kind: "null" }
  | { kind: "boolean"; value: boolean }
  | { kind: "text"; value: string; title?: string }
  | { kind: "json"; value: unknown }
  | { kind: "geometry"; srid: number | null; geojson: unknown; omitted: boolean };

const operatorLabels: Record<FilterOperator, MessageKey> = {
  eq: "operatorEq",
  ne: "operatorNe",
  gt: "operatorGt",
  gte: "operatorGte",
  lt: "operatorLt",
  lte: "operatorLte",
  is_null: "operatorIsNull",
  contains: "operatorContains",
};

export function operatorLabel(operator: FilterOperator): MessageKey {
  return operatorLabels[operator];
}

export function columnHeading(names: Record<string, string> | null, name: string): string {
  const spanish = names?.es?.trim();
  return spanish ? spanish : name;
}

export function canSort(column: ResourceColumn): boolean {
  return column.geometry === null && !UNORDERABLE.has(baseType(column.dataType));
}

export function operatorsFor(column: ResourceColumn): FilterOperator[] {
  if (column.geometry !== null) {
    return [];
  }
  const type = baseType(column.dataType);
  if (type === "boolean") {
    return ["eq", "ne", "is_null"];
  }
  if (UNORDERABLE.has(type)) {
    return ["is_null"];
  }
  const operators: FilterOperator[] = ["eq", "ne", "gt", "gte", "lt", "lte", "is_null"];
  if (textual(type)) {
    operators.push("contains");
  }
  return operators;
}

export function recordsPath(resourceId: number, query: RecordQuery): string {
  const params = new URLSearchParams();
  params.set("limit", String(query.limit));
  params.set("offset", String(query.offset));
  params.set("sort_order", query.sortOrder);
  if (query.sortBy) {
    params.set("sort_by", query.sortBy);
  }
  if (query.filters.length > 0) {
    params.set("filters", JSON.stringify(query.filters));
  }
  return `/api/v1/data-resources/${resourceId}/records?${params.toString()}`;
}

export function readLimit(value: string | null): number {
  const parsed = Number(value);
  return RECORD_LIMITS.some((limit) => limit === parsed) ? parsed : DEFAULT_RECORD_LIMIT;
}

export function readOffset(value: string | null): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
}

export function readSortBy(value: string | null): string | null {
  if (value && IDENTIFIER.test(value)) {
    return value;
  }
  return null;
}

export function readSortOrder(value: string | null): SortOrder {
  return value === "desc" ? "desc" : "asc";
}

export function readFilters(value: string | null): RecordFilter[] {
  if (!value) {
    return [];
  }
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.flatMap((item) => {
      const filter = asFilter(item);
      return filter ? [filter] : [];
    });
  } catch {
    return [];
  }
}

export function compileFilters(
  rows: readonly FilterDraft[],
  columns: readonly ResourceColumn[],
): { ok: true; filters: RecordFilter[] } | { ok: false; problems: Record<string, MessageKey> } {
  const filled = rows.filter((row) => row.column !== "" || row.value.trim() !== "");
  if (filled.length > MAX_FILTERS) {
    return { ok: false, problems: { form: "filterLimit" } };
  }
  const problems: Record<string, MessageKey> = {};
  const filters: RecordFilter[] = [];
  for (const row of filled) {
    const column = columns.find((item) => item.name === row.column);
    if (!column) {
      problems[row.id] = "filterColumnRequired";
      continue;
    }
    const allowed = operatorsFor(column);
    if (!allowed.includes(row.operator)) {
      problems[row.id] = "filterNotAllowed";
      continue;
    }
    if (row.operator === "is_null") {
      if (row.value !== "true" && row.value !== "false") {
        problems[row.id] = "filterValueRequired";
        continue;
      }
      filters.push({ column: column.name, operator: "is_null", value: row.value === "true" });
      continue;
    }
    const raw = row.value.trim();
    if (raw === "") {
      problems[row.id] = "filterValueRequired";
      continue;
    }
    if (baseType(column.dataType) === "boolean") {
      if (raw !== "true" && raw !== "false") {
        problems[row.id] = "filterValueRequired";
        continue;
      }
      filters.push({ column: column.name, operator: row.operator, value: raw === "true" });
      continue;
    }
    if (NUMBER_TYPE.test(column.dataType)) {
      if (!/^-?\d+(\.\d+)?$/.test(raw)) {
        problems[row.id] = "filterValueRequired";
        continue;
      }
      filters.push({ column: column.name, operator: row.operator, value: Number(raw) });
      continue;
    }
    filters.push({ column: column.name, operator: row.operator, value: raw });
  }
  if (Object.keys(problems).length > 0) {
    return { ok: false, problems };
  }
  return { ok: true, filters };
}

export function presentCell(
  value: unknown,
  info: { geometry: boolean; dataType: string | null },
): CellView {
  if (info.geometry) {
    if (value === null || value === undefined) {
      return { kind: "null" };
    }
    const geometry = geometryValue(value);
    if (geometry) {
      return geometry;
    }
  }
  if (value === null || value === undefined) {
    return { kind: "null" };
  }
  if (typeof value === "boolean") {
    return { kind: "boolean", value };
  }
  if (typeof value === "number") {
    return { kind: "text", value: String(value) };
  }
  if (typeof value === "string") {
    return textCell(value, info.dataType);
  }
  if (Array.isArray(value) || isRecord(value)) {
    const geometry = info.geometry ? geometryValue(value) : null;
    return geometry ?? { kind: "json", value };
  }
  return { kind: "text", value: String(value) };
}

export function parseRecordPage(value: unknown): RecordPage {
  if (
    !isRecord(value) ||
    !Array.isArray(value.items) ||
    !Array.isArray(value.columns) ||
    typeof value.pagination_stable !== "boolean"
  ) {
    throw invalidResponse();
  }
  return {
    items: value.items.map(parseRow),
    columns: value.columns.map(parseColumn),
    limit: requiredCount(value.limit),
    offset: requiredCount(value.offset),
    total: requiredCount(value.total),
    paginationStable: value.pagination_stable,
  };
}

function parseRow(value: unknown): RecordRow {
  if (!isRecord(value) || !Array.isArray(value.values)) {
    throw invalidResponse();
  }
  return {
    values: value.values.map((cell) => {
      if (!isRecord(cell) || typeof cell.column !== "string") {
        throw invalidResponse();
      }
      return { column: cell.column, value: cell.value ?? null };
    }),
  };
}

function parseColumn(value: unknown): RecordColumnView {
  if (!isRecord(value) || typeof value.is_primary_geometry !== "boolean") {
    throw invalidResponse();
  }
  return {
    name: requiredText(value.name),
    ordinal: requiredCount(value.ordinal),
    displayOrder: optionalCount(value.display_order),
    displayNames: parseNames(value.display_names),
    isPrimaryGeometry: value.is_primary_geometry,
    geometrySrid: optionalCount(value.geometry_srid),
  };
}

function parseNames(value: unknown): Record<string, string> | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (!isRecord(value)) {
    throw invalidResponse();
  }
  const names: Record<string, string> = {};
  for (const [language, label] of Object.entries(value)) {
    if (typeof label === "string") {
      names[language] = label;
    }
  }
  return names;
}

function asFilter(value: unknown): RecordFilter | null {
  if (!isRecord(value) || typeof value.column !== "string" || typeof value.operator !== "string") {
    return null;
  }
  if (!FILTER_OPERATORS.some((operator) => operator === value.operator)) {
    return null;
  }
  const operator = value.operator as FilterOperator;
  if (operator === "is_null") {
    return typeof value.value === "boolean"
      ? { column: value.column, operator, value: value.value }
      : null;
  }
  if (typeof value.value === "string" || typeof value.value === "number" || typeof value.value === "boolean") {
    return { column: value.column, operator, value: value.value };
  }
  return null;
}

function geometryValue(value: unknown): CellView | null {
  if (!isRecord(value) || !("srid" in value)) {
    return null;
  }
  const omitted = value.omitted === "too_large";
  if (!("geojson" in value) && !omitted) {
    return null;
  }
  if (value.srid !== null && typeof value.srid !== "number") {
    return null;
  }
  return {
    kind: "geometry",
    srid: typeof value.srid === "number" ? value.srid : null,
    geojson: "geojson" in value ? value.geojson : null,
    omitted,
  };
}

function textCell(value: string, dataType: string | null): CellView {
  const formatted = dataType ? formatByType(value, dataType) : value;
  if (formatted.length > 120) {
    return { kind: "text", value: `${formatted.slice(0, 117)}…`, title: formatted };
  }
  return { kind: "text", value: formatted };
}

function formatByType(value: string, dataType: string): string {
  const type = baseType(dataType);
  if (type === "date") {
    const match = DATE_ONLY.exec(value);
    return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
  }
  if (type.startsWith("timestamp")) {
    return formatTimestamp(value);
  }
  return value;
}

function textual(type: string): boolean {
  return type === "text" || type === "name" || type === "citext" || type.startsWith("character");
}

function baseType(dataType: string): string {
  return dataType.trim().toLowerCase();
}

function requiredText(value: unknown): string {
  if (typeof value !== "string" || value.trim() === "") {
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

function optionalCount(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  return requiredCount(value);
}

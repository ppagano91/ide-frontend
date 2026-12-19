import type { MessageKey } from "../../i18n/messages.ts";
import { invalidResponse } from "../../services/api/errors.ts";
import { isRecord } from "../../services/api/json.ts";
import type { GeometryInfo } from "./api.ts";

export const REGISTERED_PAGE_SIZE = 50;

const LANGUAGE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/;
const POSITIVE = /^[1-9]\d*$/;
const MAX_SRID = 2_147_483_647;

export type RegisteredResource = {
  id: number;
  sourceId: number;
  schemaName: string;
  objectName: string;
  objectType: string;
  displaySrid: number | null;
  isActive: boolean;
  validationStatus: string;
  lastCheckedAt: string | null;
  lastVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type RegisteredPage = {
  items: RegisteredResource[];
  limit: number;
  offset: number;
  total: number;
};

export type ResourceColumn = {
  name: string;
  dataType: string;
  ordinal: number;
  nullable: boolean;
  defaultValue: string | null;
  generated: boolean;
  identity: "always" | "by_default" | null;
  inPrimaryKey: boolean;
  inForeignKey: boolean;
  geometry: GeometryInfo | null;
  displayNames: Record<string, string> | null;
  displayOrder: number | null;
  isVisible: boolean;
  isEditable: boolean;
  isRequired: boolean | null;
  isPrimaryGeometry: boolean;
  structurallyEditable: boolean;
  configured: boolean;
};

export type ColumnPage = {
  resourceId: number;
  objectType: string;
  displaySrid: number | null;
  columns: ResourceColumn[];
};

export type RequiredChoice = "unset" | "true" | "false";

export type ColumnDraft = {
  displayNames: Record<string, string>;
  displayOrder: string;
  isVisible: boolean;
  isEditable: boolean;
  isRequired: RequiredChoice;
  isPrimaryGeometry: boolean;
};

export type ColumnPatchResult =
  | { ok: true; body: Record<string, unknown> | null }
  | { ok: false; problem: MessageKey };

export function registeredResourcesPath(
  offset: number,
  sourceId: number | null,
  limit = REGISTERED_PAGE_SIZE,
): string {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (sourceId !== null) {
    params.set("source_id", String(sourceId));
  }
  return `/api/v1/data-resources?${params.toString()}`;
}

export function registeredResourcePath(resourceId: number): string {
  return `/api/v1/data-resources/${resourceId}`;
}

export type QueryableResource = {
  id: number;
  schemaName: string;
  objectName: string;
  objectType: string;
  sourceName: string;
  isActive: boolean;
  available: boolean;
};

export type QueryablePage = {
  items: QueryableResource[];
  limit: number;
  offset: number;
  total: number;
};

export function queryableResourcesPath(offset: number, sourceId: number | null, limit = 100): string {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (sourceId !== null) {
    params.set("source_id", String(sourceId));
  }
  return `/api/v1/data-resources/queryable?${params.toString()}`;
}

export function queryableResourcePath(resourceId: number): string {
  return `/api/v1/data-resources/queryable/${resourceId}`;
}

export function parseQueryablePage(value: unknown): QueryablePage {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw invalidResponse();
  }
  return {
    items: value.items.map(parseQueryableResource),
    limit: Number(value.limit),
    offset: Number(value.offset),
    total: Number(value.total),
  };
}

export function parseQueryableResource(value: unknown): QueryableResource {
  if (!isRecord(value) || typeof value.id !== "number") {
    throw invalidResponse();
  }
  return {
    id: value.id,
    schemaName: String(value.schema_name ?? ""),
    objectName: String(value.object_name ?? ""),
    objectType: String(value.object_type ?? ""),
    sourceName: String(value.source_name ?? ""),
    isActive: value.is_active === true,
    available: value.available === true,
  };
}

export function resourceColumnsPath(resourceId: number): string {
  return `/api/v1/data-resources/${resourceId}/columns`;
}

export function columnConfigPath(resourceId: number, columnName: string): string {
  return `${resourceColumnsPath(resourceId)}/${encodeURIComponent(columnName)}/config`;
}

export function displaySridPath(resourceId: number): string {
  return `/api/v1/data-resources/${resourceId}/display-srid`;
}

export function resourceStatusPath(resourceId: number): string {
  return `/api/v1/data-resources/${resourceId}/status`;
}

export function resourceVerifyPath(resourceId: number): string {
  return `/api/v1/data-resources/${resourceId}/verify`;
}

export function registrationKey(schemaName: string, objectName: string): string {
  return `${schemaName}.${objectName}`;
}

export function validationLabel(status: string): MessageKey | null {
  if (status === "VALID") {
    return "validationValid";
  }
  if (status === "PENDING") {
    return "validationPending";
  }
  if (status === "NOT_FOUND") {
    return "validationNotFound";
  }
  if (status === "ERROR") {
    return "validationErrorStatus";
  }
  return null;
}

export function outcomeLabel(outcome: string): MessageKey | null {
  if (outcome === "valid") {
    return "outcomeValid";
  }
  if (outcome === "not_found") {
    return "outcomeNotFound";
  }
  if (outcome === "incompatible") {
    return "outcomeIncompatible";
  }
  if (outcome === "unavailable") {
    return "outcomeUnavailable";
  }
  return null;
}

export function parseRegisteredPage(value: unknown): RegisteredPage {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw invalidResponse();
  }
  return {
    items: value.items.map(parseRegisteredResource),
    limit: requiredCount(value.limit),
    offset: requiredCount(value.offset),
    total: requiredCount(value.total),
  };
}

export function parseRegisteredResource(value: unknown): RegisteredResource {
  if (!isRecord(value) || typeof value.is_active !== "boolean") {
    throw invalidResponse();
  }
  return {
    id: requiredId(value.id),
    sourceId: requiredId(value.source_id),
    schemaName: requiredText(value.schema_name),
    objectName: requiredText(value.object_name),
    objectType: requiredText(value.object_type),
    displaySrid: optionalCount(value.display_srid),
    isActive: value.is_active,
    validationStatus: requiredText(value.validation_status),
    lastCheckedAt: optionalText(value.last_checked_at),
    lastVerifiedAt: optionalText(value.last_verified_at),
    createdAt: requiredText(value.created_at),
    updatedAt: requiredText(value.updated_at),
  };
}

export function parseVerification(value: unknown): RegisteredResource & { outcome: string } {
  const resource = parseRegisteredResource(value);
  if (!isRecord(value)) {
    throw invalidResponse();
  }
  return { ...resource, outcome: requiredText(value.outcome) };
}

export function parseColumnPage(value: unknown): ColumnPage {
  if (!isRecord(value) || !Array.isArray(value.columns)) {
    throw invalidResponse();
  }
  return {
    resourceId: requiredId(value.resource_id),
    objectType: requiredText(value.object_type),
    displaySrid: optionalCount(value.display_srid),
    columns: value.columns.map(parseResourceColumn),
  };
}

export function parseResourceColumn(value: unknown): ResourceColumn {
  if (
    !isRecord(value) ||
    typeof value.nullable !== "boolean" ||
    typeof value.generated !== "boolean" ||
    typeof value.in_primary_key !== "boolean" ||
    typeof value.in_foreign_key !== "boolean" ||
    typeof value.is_visible !== "boolean" ||
    typeof value.is_editable !== "boolean" ||
    typeof value.is_primary_geometry !== "boolean" ||
    typeof value.structurally_editable !== "boolean" ||
    typeof value.configured !== "boolean"
  ) {
    throw invalidResponse();
  }
  return {
    name: requiredText(value.name),
    dataType: requiredText(value.data_type),
    ordinal: requiredCount(value.ordinal),
    nullable: value.nullable,
    defaultValue: optionalText(value.default_value),
    generated: value.generated,
    identity: parseIdentity(value.identity),
    inPrimaryKey: value.in_primary_key,
    inForeignKey: value.in_foreign_key,
    geometry: value.geometry === null ? null : parseGeometry(value.geometry),
    displayNames: parseLabels(value.display_names),
    displayOrder: optionalCount(value.display_order),
    isVisible: value.is_visible,
    isEditable: value.is_editable,
    isRequired: parseRequired(value.is_required),
    isPrimaryGeometry: value.is_primary_geometry,
    structurallyEditable: value.structurally_editable,
    configured: value.configured,
  };
}

export function columnPatch(
  column: ResourceColumn,
  draft: ColumnDraft,
  columns: readonly ResourceColumn[],
): ColumnPatchResult {
  if (draft.isPrimaryGeometry && column.geometry === null) {
    return { ok: false, problem: "geometryNotSpatial" };
  }
  const otherPrimary = columns.some((item) => item.name !== column.name && item.isPrimaryGeometry);
  if (draft.isPrimaryGeometry && !column.isPrimaryGeometry && otherPrimary) {
    return { ok: false, problem: "primaryGeometryConflict" };
  }
  if (draft.isEditable && !column.isEditable && !column.structurallyEditable) {
    return { ok: false, problem: "columnNotEditable" };
  }
  const names = namesPatch(column.displayNames, draft.displayNames);
  if (!names.ok) {
    return names;
  }
  const order = orderPatch(column.displayOrder, draft.displayOrder);
  if (!order.ok) {
    return order;
  }
  const body: Record<string, unknown> = {};
  if (names.value !== undefined) {
    body.display_names = names.value;
  }
  if (order.value !== undefined) {
    body.display_order = order.value;
  }
  if (draft.isVisible !== column.isVisible) {
    body.is_visible = draft.isVisible;
  }
  if (draft.isEditable !== column.isEditable) {
    body.is_editable = draft.isEditable;
  }
  const required = requiredValue(draft.isRequired);
  if (required !== column.isRequired) {
    body.is_required = required;
  }
  if (draft.isPrimaryGeometry !== column.isPrimaryGeometry) {
    body.is_primary_geometry = draft.isPrimaryGeometry;
  }
  return { ok: true, body: Object.keys(body).length === 0 ? null : body };
}

export function displaySridChange(
  current: number | null,
  raw: string,
): { ok: true; body: { display_srid: number } | null } | { ok: false; problem: MessageKey } {
  const trimmed = raw.trim();
  if (!POSITIVE.test(trimmed)) {
    return { ok: false, problem: "displaySridInvalid" };
  }
  const srid = Number(trimmed);
  if (srid > MAX_SRID) {
    return { ok: false, problem: "displaySridInvalid" };
  }
  if (srid === current) {
    return { ok: true, body: null };
  }
  return { ok: true, body: { display_srid: srid } };
}

export function clearDisplaySridBody(current: number | null): { display_srid: null } | null {
  if (current === null) {
    return null;
  }
  return { display_srid: null };
}

function namesPatch(
  original: Record<string, string> | null,
  draft: Record<string, string>,
): { ok: true; value?: Record<string, string | null> | null } | { ok: false; problem: MessageKey } {
  const current = original ?? {};
  const languages = Object.keys(draft);
  if (languages.length > 8) {
    return { ok: false, problem: "displayNamesInvalid" };
  }
  const next: Record<string, string> = {};
  for (const language of languages) {
    if (!LANGUAGE.test(language)) {
      return { ok: false, problem: "languageInvalid" };
    }
    const raw = draft[language];
    if (typeof raw !== "string") {
      return { ok: false, problem: "labelInvalid" };
    }
    const label = raw.trim();
    if (label === "" || label.length > 128) {
      return { ok: false, problem: "labelInvalid" };
    }
    next[language] = label;
  }
  const changed =
    Object.keys(current).length !== Object.keys(next).length ||
    Object.entries(next).some(([language, label]) => current[language] !== label);
  if (!changed) {
    return { ok: true };
  }
  if (Object.keys(next).length === 0) {
    return { ok: true, value: null };
  }
  const patch: Record<string, string | null> = {};
  for (const [language, label] of Object.entries(next)) {
    if (current[language] !== label) {
      patch[language] = label;
    }
  }
  for (const language of Object.keys(current)) {
    if (!(language in next)) {
      patch[language] = null;
    }
  }
  return { ok: true, value: patch };
}

function orderPatch(
  current: number | null,
  raw: string,
): { ok: true; value?: number | null } | { ok: false; problem: MessageKey } {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return current === null ? { ok: true } : { ok: true, value: null };
  }
  if (!POSITIVE.test(trimmed)) {
    return { ok: false, problem: "displayOrderInvalid" };
  }
  const order = Number(trimmed);
  if (order > 10000) {
    return { ok: false, problem: "displayOrderInvalid" };
  }
  return order === current ? { ok: true } : { ok: true, value: order };
}

function requiredValue(choice: RequiredChoice): boolean | null {
  if (choice === "unset") {
    return null;
  }
  return choice === "true";
}

function parseLabels(value: unknown): Record<string, string> | null {
  if (value === null) {
    return null;
  }
  if (!isRecord(value)) {
    throw invalidResponse();
  }
  const labels: Record<string, string> = {};
  for (const [language, label] of Object.entries(value)) {
    if (language === "" || typeof label !== "string" || label === "") {
      throw invalidResponse();
    }
    labels[language] = label;
  }
  return labels;
}

function parseIdentity(value: unknown): "always" | "by_default" | null {
  if (value === null) {
    return null;
  }
  if (value === "always" || value === "by_default") {
    return value;
  }
  throw invalidResponse();
}

function parseRequired(value: unknown): boolean | null {
  if (value === null) {
    return null;
  }
  if (typeof value === "boolean") {
    return value;
  }
  throw invalidResponse();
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

function requiredId(value: unknown): number {
  const id = requiredCount(value);
  if (id < 1) {
    throw invalidResponse();
  }
  return id;
}

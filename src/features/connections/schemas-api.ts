import type { MessageKey } from "../../i18n/messages.ts";
import { invalidResponse } from "../../services/api/errors.ts";
import { isRecord } from "../../services/api/json.ts";

const IDENTIFIER = /^[a-z_][a-z0-9_]{0,62}$/;
const RESERVED = new Set(["ide_catalog", "information_schema", "pg_catalog", "pg_toast"]);

export type AuthorizedSchema = {
  schemaName: string;
  isEnabled: boolean;
};

export function authorizedSchemasPath(sourceId: number): string {
  return `/api/v1/data-sources/${sourceId}/authorized-schemas`;
}

export function authorizedSchemaPath(sourceId: number, schemaName: string): string {
  return `${authorizedSchemasPath(sourceId)}/${encodeURIComponent(schemaName)}`;
}

export function schemaNameProblem(value: string): MessageKey | null {
  const name = value.trim();
  if (name === "") {
    return "schemaNameRequired";
  }
  if (RESERVED.has(name) || name.startsWith("pg_")) {
    return "schemaReserved";
  }
  if (!IDENTIFIER.test(name)) {
    return "schemaNameInvalid";
  }
  return null;
}

export function parseAuthorizedSchemas(value: unknown): AuthorizedSchema[] {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw invalidResponse();
  }
  return value.items.map((item) => {
    if (!isRecord(item) || typeof item.is_enabled !== "boolean") {
      throw invalidResponse();
    }
    const schemaName = item.schema_name;
    if (typeof schemaName !== "string" || schemaName === "") {
      throw invalidResponse();
    }
    return { schemaName, isEnabled: item.is_enabled };
  });
}

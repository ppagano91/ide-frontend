import { invalidResponse } from "../../services/api/errors.ts";
import { isRecord } from "../../services/api/json.ts";

export type PublicationTarget = {
  id: number;
  name: string;
  baseUrl: string;
};

export const PUBLICATION_PAGE_SIZE = 50;

export type Publication = {
  id: number;
  datasetId: number;
  datasetCode: string | null;
  datasetName: string | null;
  geoserverId: number;
  geoserverName: string | null;
  workspaceName: string;
  datastoreName: string | null;
  layerName: string;
  featureTypeName: string | null;
  nativeName: string | null;
  geometryColumn: string | null;
  geometryType: string | null;
  nativeSrid: number | null;
  datastoreHost: string | null;
  datastorePort: number | null;
  datastoreDatabase: string | null;
  datastoreSchema: string | null;
  datastoreUsername: string | null;
  datastoreManaged: boolean;
  layerManaged: boolean;
  isActive: boolean;
  validationStatus: string;
  lastCheckedAt: string | null;
  lastVerifiedAt: string | null;
  lastErrorCode: string | null;
  createdAt: string;
  updatedAt: string;
};

export type OgcService = {
  service: string;
  status: string;
  capabilitiesUrl: string | null;
  apiUrl: string | null;
  collectionUrl: string | null;
  openapiUrl: string | null;
  documentationUrl: string | null;
};

export type PublicationServices = {
  qualifiedName: string;
  wmsUrl: string;
  wfsUrl: string;
  wmsAvailable: boolean;
  wfsAvailable: boolean;
  items: OgcService[];
};

export type ExistingLayer = {
  workspaceName: string;
  datastoreName: string;
  layerName: string;
};

export type LayerInspection = {
  workspaceName: string;
  datastoreName: string;
  layerName: string;
  nativeName: string;
  srid: number;
  databaseName: string;
  schemaName: string;
  dbtype: string;
};

export type PublicationDraft = {
  geoserverId: string;
  workspaceName: string;
  datastoreName: string;
  layerName: string;
  datastoreHost: string;
  datastorePort: string;
  datastoreDatabase: string;
  datastoreSchema: string;
  datastoreUsername: string;
  datastorePassword: string;
};

export function publicationTargetsPath(): string {
  return "/api/v1/publications/targets";
}

export function publicationWorkspacesPath(instanceId: number): string {
  return `/api/v1/publications/targets/${instanceId}/workspaces`;
}

export function publicationLayersPath(instanceId: number, workspace: string): string {
  return `/api/v1/publications/targets/${instanceId}/layers?workspace=${encodeURIComponent(workspace)}`;
}

export function publicationLayerInspectPath(
  instanceId: number,
  workspace: string,
  datastore: string,
  layer: string,
  datasetId: number,
): string {
  return `/api/v1/publications/targets/${instanceId}/layers/${encodeURIComponent(workspace)}/${encodeURIComponent(datastore)}/${encodeURIComponent(layer)}?dataset_id=${datasetId}`;
}

export function publicationLinkPath(): string {
  return "/api/v1/publications/link";
}

export function publicationsPath(datasetId: number): string {
  return `/api/v1/publications?dataset_id=${datasetId}`;
}

export function publicationListPath(
  offset: number,
  query: string,
  status: string,
  geoserverId: string,
): string {
  const params = new URLSearchParams({
    limit: String(PUBLICATION_PAGE_SIZE),
    offset: String(offset),
  });
  if (query !== "") {
    params.set("q", query);
  }
  if (status !== "") {
    params.set("validation_status", status);
  }
  if (geoserverId !== "") {
    params.set("geoserver_id", geoserverId);
  }
  return `/api/v1/publications?${params.toString()}`;
}

export function publicationPath(publicationId: number): string {
  return `/api/v1/publications/${publicationId}`;
}

export function publicationVerifyPath(publicationId: number): string {
  return `/api/v1/publications/${publicationId}/verify`;
}

export function publicationServicesPath(publicationId: number): string {
  return `/api/v1/publications/${publicationId}/services`;
}

export function publicationUnpublishPath(publicationId: number): string {
  return `/api/v1/publications/${publicationId}/unpublish`;
}

export type PublicationPage = {
  items: Publication[];
  limit: number;
  offset: number;
  total: number;
};

export function parseTargets(payload: unknown): PublicationTarget[] {
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw invalidResponse();
  }
  return payload.items.map((item) => {
    if (!isRecord(item)) {
      throw invalidResponse();
    }
    return {
      id: requiredId(item.id),
      name: requiredText(item.name),
      baseUrl: requiredText(item.base_url),
    };
  });
}

export function parseLayers(payload: unknown): ExistingLayer[] {
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw invalidResponse();
  }
  return payload.items.map((item) => {
    if (!isRecord(item)) {
      throw invalidResponse();
    }
    return {
      workspaceName: requiredText(item.workspace_name),
      datastoreName: requiredText(item.datastore_name),
      layerName: requiredText(item.layer_name),
    };
  });
}

export function parseInspection(payload: unknown): LayerInspection {
  if (!isRecord(payload)) {
    throw invalidResponse();
  }
  if ("password" in payload || "credential_reference" in payload) {
    throw invalidResponse();
  }
  return {
    workspaceName: requiredText(payload.workspace_name),
    datastoreName: requiredText(payload.datastore_name),
    layerName: requiredText(payload.layer_name),
    nativeName: requiredText(payload.native_name),
    srid: requiredId(payload.srid),
    databaseName: requiredText(payload.database_name),
    schemaName: requiredText(payload.schema_name),
    dbtype: requiredText(payload.dbtype),
  };
}

export function parseWorkspaces(payload: unknown): string[] {
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw invalidResponse();
  }
  return payload.items.map((item) => requiredText(item));
}

export function parsePublicationPage(payload: unknown): Publication[] {
  return parsePublicationList(payload).items;
}

export function parsePublicationList(payload: unknown): PublicationPage {
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw invalidResponse();
  }
  return {
    items: payload.items.map(parsePublication),
    limit: requiredCount(payload.limit),
    offset: requiredCount(payload.offset),
    total: requiredCount(payload.total),
  };
}

export function parsePublication(payload: unknown): Publication {
  if (!isRecord(payload)) {
    throw invalidResponse();
  }
  if ("datastore_password" in payload || "datastore_credential_reference" in payload) {
    throw invalidResponse();
  }
  return {
    id: requiredId(payload.id),
    datasetId: requiredId(payload.dataset_id),
    datasetCode: optionalText(payload.dataset_code ?? null),
    datasetName: optionalText(payload.dataset_name ?? null),
    geoserverId: requiredId(payload.geoserver_id),
    geoserverName: optionalText(payload.geoserver_name ?? null),
    workspaceName: requiredText(payload.workspace_name),
    datastoreName: optionalText(payload.datastore_name),
    layerName: requiredText(payload.layer_name),
    featureTypeName: optionalText(payload.feature_type_name),
    nativeName: optionalText(payload.native_name),
    geometryColumn: optionalText(payload.geometry_column),
    geometryType: optionalText(payload.geometry_type),
    nativeSrid: optionalNumber(payload.native_srid),
    datastoreHost: optionalText(payload.datastore_host),
    datastorePort: optionalNumber(payload.datastore_port),
    datastoreDatabase: optionalText(payload.datastore_database),
    datastoreSchema: optionalText(payload.datastore_schema),
    datastoreUsername: optionalText(payload.datastore_username),
    datastoreManaged: requiredBoolean(payload.datastore_managed),
    layerManaged: requiredBoolean(payload.layer_managed),
    isActive: requiredBoolean(payload.is_active),
    validationStatus: requiredText(payload.validation_status),
    lastCheckedAt: optionalText(payload.last_checked_at),
    lastVerifiedAt: optionalText(payload.last_verified_at),
    lastErrorCode: optionalText(payload.last_error_code),
    createdAt: requiredText(payload.created_at),
    updatedAt: requiredText(payload.updated_at),
  };
}

export function parseServices(payload: unknown): PublicationServices {
  if (!isRecord(payload)) {
    throw invalidResponse();
  }
  if ("password" in payload || "credential_reference" in payload) {
    throw invalidResponse();
  }
  if (!Array.isArray(payload.items)) {
    throw invalidResponse();
  }
  return {
    qualifiedName: requiredText(payload.qualified_name),
    wmsUrl: requiredText(payload.wms_url),
    wfsUrl: requiredText(payload.wfs_url),
    wmsAvailable: requiredBoolean(payload.wms_available),
    wfsAvailable: requiredBoolean(payload.wfs_available),
    items: payload.items.map(parseOgcService),
  };
}

function parseOgcService(payload: unknown): OgcService {
  if (!isRecord(payload)) {
    throw invalidResponse();
  }
  return {
    service: requiredText(payload.service),
    status: requiredText(payload.status),
    capabilitiesUrl: optionalText(payload.capabilities_url),
    apiUrl: optionalText(payload.api_url),
    collectionUrl: optionalText(payload.collection_url),
    openapiUrl: optionalText(payload.openapi_url),
    documentationUrl: optionalText(payload.documentation_url),
  };
}

function requiredCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw invalidResponse();
  }
  return value;
}

function requiredId(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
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

function optionalText(value: unknown): string | null {
  if (value === null) {
    return null;
  }
  return requiredText(value);
}

function optionalNumber(value: unknown): number | null {
  if (value === null) {
    return null;
  }
  if (typeof value !== "number" || !Number.isInteger(value)) {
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

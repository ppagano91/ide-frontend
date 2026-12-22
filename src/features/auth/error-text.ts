import { text, type MessageKey } from "../../i18n/messages.ts";
import { type ApiError, type ApiErrorKind } from "../../services/api/errors.ts";

const REQUEST_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

const codes: Record<string, MessageKey> = {
  network_error: "networkError",
  unauthenticated: "sessionExpired",
  forbidden: "forbiddenAction",
  csrf_required: "csrfRequired",
  bff_not_configured: "loginUnavailable",
  authentication_unavailable: "authUnavailable",
  invalid_response: "invalidResponse",
  http_error: "requestFailed",
  internal_error: "requestFailed",
  not_found: "connectionMissing",
  name_conflict: "nameConflict",
  source_in_use: "sourceInUse",
  destination_not_allowed: "destinationNotAllowed",
  catalog_role_forbidden: "catalogRoleForbidden",
  credential_unavailable: "credentialUnavailable",
  master_key_unavailable: "masterKeyUnavailable",
  master_key_invalid: "masterKeyInvalid",
  schema_not_allowed: "schemaNotAllowed",
  schema_not_found: "schemaNotFound",
  connectivity_failed: "connectivityFailed",
  validation_error: "validationError",
  source_inactive: "sourceInactive",
  source_not_found: "sourceNotFound",
  object_not_found: "objectNotFound",
  discovery_forbidden: "discoveryForbidden",
  resource_conflict: "resourceConflict",
  column_not_found: "columnNotFound",
  primary_geometry_conflict: "primaryGeometryConflict",
  geometry_not_spatial: "geometryNotSpatial",
  column_not_editable: "columnNotEditable",
  display_names_invalid: "displayNamesInvalid",
  srid_not_found: "sridNotFound",
  srid_unavailable: "sridUnavailable",
  resource_inactive: "resourceInactiveError",
  resource_not_valid: "resourceNotValid",
  unstable_order: "unstableOrder",
  sort_not_allowed: "sortNotAllowed",
  filter_not_allowed: "filterNotAllowed",
  geometry_unavailable: "geometryUnavailable",
  query_timeout: "queryTimeout",
  record_read_failed: "recordReadFailed",
  dataset_code_conflict: "datasetCodeConflict",
  dataset_resource_conflict: "datasetResourceConflict",
  dataset_link_locked: "datasetLinkLocked",
  profile_code_conflict: "profileCodeConflict",
  last_admin: "lastAdmin",
  permission_escalation: "permissionEscalation",
  user_disabled: "userDisabled",
  url_conflict: "urlConflict",
  authentication_failed: "geoserverAuthFailed",
  geoserver_timeout: "geoserverTimeout",
  redirect_not_allowed: "geoserverRedirect",
  geoserver_unexpected: "geoserverUnexpected",
  dataset_inactive: "publicationDatasetInactive",
  dataset_private: "publicationDatasetPrivate",
  geometry_missing: "publicationGeometryMissing",
  geometry_ambiguous: "publicationGeometryAmbiguous",
  srid_invalid: "publicationSridInvalid",
  publication_name_invalid: "publicationNameInvalid",
  publication_exists: "publicationExists",
  datastore_conflict: "publicationDatastoreConflict",
  layer_conflict: "publicationLayerConflict",
  layer_missing: "publicationLayerMissing",
  layer_not_postgis: "publicationNotPostgis",
  layer_origin_mismatch: "publicationOriginMismatch",
  srid_mismatch: "publicationSridMismatch",
  publication_not_ready: "publicationNotReady",
  publication_failed: "publicationFailed",
  compensation_failed: "publicationCompensationFailed",
  workspace_not_found: "publicationWorkspaceMissing",
  geoserver_unavailable: "publicationGeoserverUnavailable",
  publication_not_found: "publicationMissing",
  geoserver_not_found: "geoserverMissing",
  datastore_missing: "publicationDatastoreMissing",
  publication_inconsistent: "publicationInconsistent",
  publication_managed: "publicationManaged",
  publication_not_managed: "publicationNotManaged",
  publication_identity_unconfirmed: "publicationIdentityUnconfirmed",
  unpublish_incomplete: "publicationUnpublishIncomplete",
  publication_exposed: "publicationExposed",
  publication_status_invalid: "publicationStatusInvalid",
};

export function describePublicationError(error: ApiError): string {
  if (error.code === "not_found") {
    return text("datasetMissing");
  }
  return describeError(error);
}

export function describeGeoserverError(error: ApiError): string {
  if (error.code === "not_found") {
    return text("geoserverMissing");
  }
  return describeError(error);
}

export function describeUserError(error: ApiError): string {
  if (error.code === "not_found") {
    return text("userMissing");
  }
  return describeError(error);
}

export function describeProfileError(error: ApiError): string {
  if (error.code === "not_found") {
    return text("profileMissing");
  }
  return describeError(error);
}

export function describeDatasetError(error: ApiError): string {
  if (error.code === "not_found") {
    return text("datasetMissing");
  }
  if (error.code === "resource_not_found") {
    return text("datasetResourceMissing");
  }
  return describeError(error);
}

export function describeResourceError(error: ApiError): string {
  if (error.code === "not_found") {
    return text("resourceMissing");
  }
  if (error.code === "unstable_order") {
    return text("unstableOrder");
  }
  return describeError(error);
}

const fallback: Record<ApiErrorKind, MessageKey> = {
  network: "networkError",
  unauthorized: "sessionExpired",
  forbidden: "forbiddenAction",
  http: "requestFailed",
};

export function describeError(error: ApiError): string {
  const key = codes[error.code] ?? fallback[error.kind];
  const reference =
    error.requestId && REQUEST_ID.test(error.requestId) && error.requestId !== "-"
      ? ` Referencia: ${error.requestId}.`
      : "";
  return `${text(key)}${reference}`;
}

import { apiRequest } from "../../services/api/client.ts";
import { invalidResponse } from "../../services/api/errors.ts";
import { isRecord } from "../../services/api/json.ts";
import { usableWmsUrl } from "./wms.ts";

export type ViewerPublication = {
  id: number;
  datasetId: number;
  datasetTitle: string;
  description: string | null;
  workspace: string;
  layerName: string;
  qualifiedName: string;
  wmsUrl: string;
  crs: string;
  crsSupported: boolean;
  queryable: boolean;
  infoFormats: string[];
};

export async function loadViewerLayers(signal?: AbortSignal): Promise<ViewerPublication[]> {
  const payload = await apiRequest({ path: "/api/v1/viewer/layers", signal });
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw invalidResponse();
  }
  return payload.items.map(parsePublication);
}

function parsePublication(value: unknown): ViewerPublication {
  if (!isRecord(value)) {
    throw invalidResponse();
  }
  const id = asPositiveInt(value.id);
  const datasetId = asPositiveInt(value.dataset_id);
  const datasetTitle = asText(value.dataset_title);
  const workspace = asText(value.workspace);
  const layerName = asText(value.layer_name);
  const qualifiedName = asText(value.qualified_name);
  const wmsUrl = typeof value.wms_url === "string" ? usableWmsUrl(value.wms_url) : null;
  const crs = asText(value.crs);
  if (
    id === null ||
    datasetId === null ||
    datasetTitle === null ||
    workspace === null ||
    layerName === null ||
    qualifiedName === null ||
    wmsUrl === null ||
    crs === null ||
    typeof value.crs_supported !== "boolean" ||
    typeof value.queryable !== "boolean" ||
    !Array.isArray(value.info_formats) ||
    value.info_formats.some((item) => typeof item !== "string")
  ) {
    throw invalidResponse();
  }
  const description =
    value.description === null || value.description === undefined
      ? null
      : asText(value.description);
  if (value.description !== null && value.description !== undefined && description === null) {
    throw invalidResponse();
  }
  return {
    id,
    datasetId,
    datasetTitle,
    description,
    workspace,
    layerName,
    qualifiedName,
    wmsUrl,
    crs,
    crsSupported: value.crs_supported,
    queryable: value.queryable,
    infoFormats: value.info_formats.filter((item): item is string => typeof item === "string"),
  };
}

function asPositiveInt(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 ? value : null;
}

function asText(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

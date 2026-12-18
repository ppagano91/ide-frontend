import { isRecord } from "../../services/api/json.ts";

export const DATASETS_PAGE_SIZE = 50;

export type DatasetStatus = "ACTIVE" | "INACTIVE";
export type DatasetVisibility = "PUBLIC" | "PRIVATE";

export type DatasetResource = {
  id: number;
  sourceId: number;
  schemaName: string;
  objectName: string;
  objectType: string;
  isActive: boolean;
  validationStatus: string;
  sourceIsActive: boolean;
};

export type DatasetResourceChoice = DatasetResource & {
  datasetId: number | null;
};

export type Dataset = {
  id: number;
  resourceId: number;
  code: string;
  name: string;
  description: string | null;
  status: DatasetStatus;
  visibility: DatasetVisibility;
  createdAt: string;
  updatedAt: string;
  resource: DatasetResource;
};

export type DatasetPage = {
  items: Dataset[];
  limit: number;
  offset: number;
  total: number;
};

export function datasetsPath(offset: number, status: string, query: string): string {
  const params = new URLSearchParams({
    limit: String(DATASETS_PAGE_SIZE),
    offset: String(offset),
  });
  if (status === "ACTIVE" || status === "INACTIVE") {
    params.set("status", status);
  }
  if (query.trim() !== "") {
    params.set("q", query.trim());
  }
  return `/api/v1/datasets?${params.toString()}`;
}

export function datasetPath(datasetId: number): string {
  return `/api/v1/datasets/${datasetId}`;
}

export function datasetResourcesPath(offset: number): string {
  return `/api/v1/datasets/resources?limit=${DATASETS_PAGE_SIZE}&offset=${offset}`;
}

export function parseDatasetPage(payload: unknown): DatasetPage {
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw new Error("invalid dataset page");
  }
  return {
    items: payload.items.map(parseDataset),
    limit: readNumber(payload.limit),
    offset: readNumber(payload.offset),
    total: readNumber(payload.total),
  };
}

export function parseDataset(payload: unknown): Dataset {
  if (!isRecord(payload)) {
    throw new Error("invalid dataset");
  }
  const status = payload.status;
  const visibility = payload.visibility;
  if (status !== "ACTIVE" && status !== "INACTIVE") {
    throw new Error("invalid dataset status");
  }
  if (visibility !== "PUBLIC" && visibility !== "PRIVATE") {
    throw new Error("invalid dataset visibility");
  }
  return {
    id: readNumber(payload.id),
    resourceId: readNumber(payload.resource_id),
    code: readString(payload.code),
    name: readString(payload.name),
    description: payload.description === null ? null : readString(payload.description),
    status,
    visibility,
    createdAt: readString(payload.created_at),
    updatedAt: readString(payload.updated_at),
    resource: parseResource(payload.resource),
  };
}

export function parseResourceChoices(payload: unknown): {
  items: DatasetResourceChoice[];
  total: number;
} {
  if (!isRecord(payload) || !Array.isArray(payload.items)) {
    throw new Error("invalid resource page");
  }
  return {
    items: payload.items.map((item) => {
      const resource = parseResource(item);
      if (!isRecord(item)) {
        throw new Error("invalid resource");
      }
      const datasetId = item.dataset_id;
      if (datasetId !== null && typeof datasetId !== "number") {
        throw new Error("invalid dataset id");
      }
      return { ...resource, datasetId };
    }),
    total: readNumber(payload.total),
  };
}

function parseResource(payload: unknown): DatasetResource {
  if (!isRecord(payload)) {
    throw new Error("invalid resource");
  }
  return {
    id: readNumber(payload.id),
    sourceId: readNumber(payload.source_id),
    schemaName: readString(payload.schema_name),
    objectName: readString(payload.object_name),
    objectType: readString(payload.object_type),
    isActive: payload.is_active === true,
    validationStatus: readString(payload.validation_status),
    sourceIsActive: payload.source_is_active === true,
  };
}

function readString(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("invalid text");
  }
  return value;
}

function readNumber(value: unknown): number {
  if (typeof value !== "number") {
    throw new Error("invalid number");
  }
  return value;
}

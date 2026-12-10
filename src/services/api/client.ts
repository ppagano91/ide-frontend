import { apiBaseUrl } from "../../app/config.ts";
import { ApiError, isAbortError } from "./errors.ts";
import { isRecord } from "./json.ts";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

const MUTATING = new Set<HttpMethod>(["POST", "PUT", "PATCH", "DELETE"]);

export type ApiRequest = {
  path: string;
  method?: HttpMethod;
  body?: unknown;
  csrfToken?: string;
  signal?: AbortSignal;
};

export async function apiRequest(request: ApiRequest): Promise<unknown> {
  const method = request.method ?? "GET";
  if (!request.path.startsWith("/")) {
    throw new Error("API paths must start with a slash.");
  }
  const headers = new Headers({ Accept: "application/json" });
  if (request.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (MUTATING.has(method) && request.csrfToken) {
    headers.set("X-CSRF-Token", request.csrfToken);
  }

  const url = new URL(request.path, `${apiBaseUrl()}/`);
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      credentials: "include",
      cache: "no-store",
      redirect: "error",
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
      signal: request.signal,
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    throw new ApiError({
      kind: "network",
      status: 0,
      code: "network_error",
      message: "The server could not be reached.",
      requestId: null,
    });
  }

  const payload = await readPayload(response);
  if (!response.ok) {
    throw toHttpError(response.status, payload);
  }
  return payload;
}

async function readPayload(response: Response): Promise<unknown> {
  if (response.status === 204) {
    return null;
  }
  const text = await response.text();
  if (text === "") {
    return null;
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function toHttpError(status: number, payload: unknown): ApiError {
  const envelope = readEnvelope(payload);
  const kind = status === 401 ? "unauthorized" : status === 403 ? "forbidden" : "http";
  return new ApiError({
    kind,
    status,
    code: envelope?.code ?? "http_error",
    message: envelope?.message ?? "The request could not be completed.",
    requestId: envelope?.requestId ?? null,
  });
}

function readEnvelope(
  payload: unknown,
): { code: string; message: string; requestId: string | null } | null {
  if (!isRecord(payload) || !isRecord(payload.error)) {
    return null;
  }
  const code = payload.error.code;
  const message = payload.error.message;
  const requestId = payload.error.request_id;
  if (typeof code !== "string" || typeof message !== "string") {
    return null;
  }
  return {
    code,
    message,
    requestId: typeof requestId === "string" ? requestId : null,
  };
}

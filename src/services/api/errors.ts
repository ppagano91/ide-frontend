export type ApiErrorKind = "unauthorized" | "forbidden" | "http" | "network";

export type ApiErrorDetails = {
  kind: ApiErrorKind;
  status: number;
  code: string;
  message: string;
  requestId: string | null;
};

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;

  constructor(details: ApiErrorDetails) {
    super(details.message);
    this.name = "ApiError";
    this.kind = details.kind;
    this.status = details.status;
    this.code = details.code;
    this.requestId = details.requestId;
  }
}

export function invalidResponse(): ApiError {
  return new ApiError({
    kind: "http",
    status: 200,
    code: "invalid_response",
    message: "The response did not match the expected contract.",
    requestId: null,
  });
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isAbortError(error: unknown): boolean {
  return (error instanceof DOMException || error instanceof Error) && error.name === "AbortError";
}

export function asApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  return new ApiError({
    kind: "network",
    status: 0,
    code: "network_error",
    message: "The server could not be reached.",
    requestId: null,
  });
}

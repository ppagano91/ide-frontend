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
};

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

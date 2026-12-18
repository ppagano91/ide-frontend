import { apiBaseUrl } from "../../app/config.ts";
import { apiRequest } from "../../services/api/client.ts";
import { invalidResponse } from "../../services/api/errors.ts";
import { isRecord } from "../../services/api/json.ts";
import { requireHttpUrl } from "../../services/http-url.ts";
import type { CurrentUser, SessionSnapshot } from "./types.ts";

const sessionPath = "/api/v1/auth/session";
const currentUserPath = "/api/v1/auth/me";
const logoutPath = "/api/v1/auth/logout";

export function loginUrl(): string {
  return new URL("/api/v1/auth/login", `${apiBaseUrl()}/`).toString();
}

export async function fetchSession(signal: AbortSignal): Promise<SessionSnapshot> {
  return parseSession(await apiRequest({ path: sessionPath, signal }));
}

export async function fetchCurrentUser(signal: AbortSignal): Promise<CurrentUser> {
  return parseCurrentUser(await apiRequest({ path: currentUserPath, signal }));
}

export async function logoutSession(csrfToken: string): Promise<string> {
  return parseLogout(
    await apiRequest({
      path: logoutPath,
      method: "POST",
      csrfToken,
    }),
  );
}

export function parseSession(value: unknown): SessionSnapshot {
  if (!isRecord(value) || typeof value.authenticated !== "boolean") {
    throw invalidResponse();
  }
  if (!value.authenticated) {
    return { authenticated: false };
  }
  const subject = requiredText(value.subject);
  const issuer = requiredText(value.issuer);
  const csrfToken = requiredText(value.csrf_token);
  const permissions = stringList(value.permissions);
  const isActive = activeFlag(value.is_active);
  if (!subject || !issuer || !csrfToken || !permissions || isActive === null) {
    throw invalidResponse();
  }
  const expiresAt = value.expires_at;
  return {
    authenticated: true,
    subject,
    issuer,
    permissions: isActive ? permissions : [],
    csrfToken,
    expiresAt: typeof expiresAt === "string" && expiresAt !== "" ? expiresAt : null,
    displayName: presentationName(value.display_name),
    isActive,
  };
}

export function parseCurrentUser(value: unknown): CurrentUser {
  if (!isRecord(value)) {
    throw invalidResponse();
  }
  const subject = requiredText(value.subject);
  const issuer = requiredText(value.issuer);
  const permissions = stringList(value.permissions);
  const isActive = activeFlag(value.is_active);
  if (!subject || !issuer || !permissions || isActive === null) {
    throw invalidResponse();
  }
  return {
    subject,
    issuer,
    permissions: isActive ? permissions : [],
    displayName: presentationName(value.display_name),
    isActive,
  };
}

function activeFlag(value: unknown): boolean | null {
  if (value === undefined) {
    return true;
  }
  return typeof value === "boolean" ? value : null;
}

export function parseLogout(value: unknown): string {
  if (!isRecord(value) || typeof value.end_session_url !== "string") {
    throw invalidResponse();
  }
  return requireHttpUrl(value.end_session_url);
}

function presentationName(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string" || value.trim() === "" || hasControlCharacter(value)) {
    throw invalidResponse();
  }
  return value.trim();
}

function hasControlCharacter(value: string): boolean {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 32) {
      return true;
    }
  }
  return false;
}

function requiredText(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function stringList(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string")) {
    return null;
  }
  return value;
}

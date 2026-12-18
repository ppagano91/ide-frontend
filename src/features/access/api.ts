import { isRecord } from "../../services/api/json.ts";

export const USERS_PAGE_SIZE = 50;

export type ProfileSummary = {
  id: number;
  code: string;
  name: string;
  isActive: boolean;
};

export type AccessUser = {
  id: number;
  issuer: string;
  subject: string;
  displayName: string | null;
  email: string | null;
  isActive: boolean;
  profiles: ProfileSummary[];
  permissions: string[];
};

export type UserPage = {
  items: AccessUser[];
  limit: number;
  offset: number;
  total: number;
};

export type AccessProfile = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
  permissions: string[];
};

export type PermissionItem = {
  code: string;
  name: string;
};

export function usersPath(offset: number, query: string): string {
  const params = new URLSearchParams({
    limit: String(USERS_PAGE_SIZE),
    offset: String(offset),
  });
  if (query !== "") {
    params.set("q", query);
  }
  return `/api/v1/users?${params.toString()}`;
}

export function parseUserPage(value: unknown): UserPage {
  if (!isRecord(value) || !Array.isArray(value.items)) {
    throw new Error("invalid");
  }
  return {
    items: value.items.map(parseUser),
    limit: Number(value.limit),
    offset: Number(value.offset),
    total: Number(value.total),
  };
}

export function parseUser(value: unknown): AccessUser {
  if (!isRecord(value) || typeof value.id !== "number" || typeof value.subject !== "string") {
    throw new Error("invalid");
  }
  return {
    id: value.id,
    issuer: String(value.issuer ?? ""),
    subject: value.subject,
    displayName: typeof value.display_name === "string" ? value.display_name : null,
    email: typeof value.email === "string" ? value.email : null,
    isActive: value.is_active === true,
    profiles: Array.isArray(value.profiles) ? value.profiles.map(parseProfileSummary) : [],
    permissions: Array.isArray(value.permissions)
      ? value.permissions.filter((item): item is string => typeof item === "string")
      : [],
  };
}

export function parseProfile(value: unknown): AccessProfile {
  if (!isRecord(value) || typeof value.id !== "number" || typeof value.code !== "string") {
    throw new Error("invalid");
  }
  return {
    id: value.id,
    code: value.code,
    name: String(value.name ?? ""),
    description: typeof value.description === "string" ? value.description : null,
    isActive: value.is_active === true,
    permissions: Array.isArray(value.permissions)
      ? value.permissions.filter((item): item is string => typeof item === "string")
      : [],
  };
}

export function parseProfiles(value: unknown): AccessProfile[] {
  if (!Array.isArray(value)) {
    throw new Error("invalid");
  }
  return value.map(parseProfile);
}

export function parsePermissions(value: unknown): PermissionItem[] {
  if (!Array.isArray(value)) {
    throw new Error("invalid");
  }
  return value.map((item) => {
    if (!isRecord(item) || typeof item.code !== "string") {
      throw new Error("invalid");
    }
    return { code: item.code, name: typeof item.name === "string" ? item.name : item.code };
  });
}

function parseProfileSummary(value: unknown): ProfileSummary {
  if (!isRecord(value) || typeof value.id !== "number") {
    throw new Error("invalid");
  }
  return {
    id: value.id,
    code: String(value.code ?? ""),
    name: String(value.name ?? ""),
    isActive: value.is_active === true,
  };
}

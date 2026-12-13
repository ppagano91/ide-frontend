import type { MessageKey } from "../../i18n/messages.ts";
import type { DataSource } from "./api.ts";

export type ConnectionDraft = {
  name: string;
  host: string;
  port: string;
  databaseName: string;
  username: string;
  password: string;
};

export type ConnectionPayload = {
  name: string;
  host: string;
  port: number;
  database_name: string;
  username: string;
  password: string;
};

const MAX_TEXT = 256;

export function connectionProblem(
  draft: ConnectionDraft,
  mode: "create" | "edit",
): MessageKey | null {
  return (
    textProblem(draft.name, "nameRequired", "nameWhitespace") ??
    hostProblem(draft.host) ??
    portProblem(draft.port) ??
    textProblem(draft.databaseName, "databaseRequired", "databaseWhitespace") ??
    textProblem(draft.username, "usernameRequired", "usernameWhitespace") ??
    (mode === "create" ? credentialProblem(draft.password) : null)
  );
}

export function credentialProblem(password: string): MessageKey | null {
  if (password.trim() === "") {
    return "passwordRequired";
  }
  if (password.length > MAX_TEXT) {
    return "valueTooLong";
  }
  return null;
}

export function createPayload(draft: ConnectionDraft): ConnectionPayload {
  return {
    name: draft.name.trim(),
    host: draft.host.trim(),
    port: Number(draft.port.trim()),
    database_name: draft.databaseName.trim(),
    username: draft.username.trim(),
    password: draft.password,
  };
}

export function updatePayload(
  current: DataSource,
  draft: ConnectionDraft,
): Record<string, string | number> | null {
  const name = draft.name.trim();
  const host = draft.host.trim();
  const port = Number(draft.port.trim());
  const databaseName = draft.databaseName.trim();
  const username = draft.username.trim();
  const changes: Record<string, string | number> = {};
  if (name !== current.name) {
    changes.name = name;
  }
  if (host !== current.host) {
    changes.host = host;
  }
  if (port !== current.port) {
    changes.port = port;
  }
  if (databaseName !== current.databaseName) {
    changes.database_name = databaseName;
  }
  if (username !== current.username) {
    changes.username = username;
  }
  return Object.keys(changes).length === 0 ? null : changes;
}

export function draftFromSource(source: DataSource): ConnectionDraft {
  return {
    name: source.name,
    host: source.host,
    port: String(source.port),
    databaseName: source.databaseName,
    username: source.username,
    password: "",
  };
}

function textProblem(
  value: string,
  emptyKey: MessageKey,
  spaceKey: MessageKey,
): MessageKey | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return emptyKey;
  }
  if (trimmed.length > MAX_TEXT) {
    return "valueTooLong";
  }
  if (/\s/u.test(trimmed)) {
    return spaceKey;
  }
  return null;
}

function hostProblem(value: string): MessageKey | null {
  const trimmed = value.trim();
  if (trimmed === "") {
    return "hostRequired";
  }
  if (trimmed.length > MAX_TEXT || /\s/u.test(trimmed) || trimmed.endsWith(".")) {
    return "hostMustBeIp";
  }
  if (trimmed.includes(":")) {
    return ipv6Problem(trimmed);
  }
  return ipv4Problem(trimmed);
}

function portProblem(value: string): MessageKey | null {
  const trimmed = value.trim();
  if (!/^[1-9]\d{0,4}$/.test(trimmed)) {
    return "portInvalid";
  }
  const port = Number(trimmed);
  if (port < 1 || port > 65535) {
    return "portInvalid";
  }
  return null;
}

function ipv4Problem(value: string): MessageKey | null {
  const parts = value.split(".");
  if (parts.length !== 4) {
    return "hostMustBeIp";
  }
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part) || (part.length > 1 && part.startsWith("0"))) {
      return "hostMustBeIp";
    }
    const octet = Number(part);
    if (octet > 255) {
      return "hostMustBeIp";
    }
    octets.push(octet);
  }
  const [first, second, third, fourth] = octets;
  if (first === 0 && second === 0 && third === 0 && fourth === 0) {
    return "hostRejected";
  }
  if (first !== undefined && first >= 224 && first <= 239) {
    return "hostRejected";
  }
  return null;
}

function ipv6Problem(value: string): MessageKey | null {
  let hostname: string;
  try {
    hostname = new URL(`http://[${value}]`).hostname;
  } catch {
    return "hostMustBeIp";
  }
  const bare =
    hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
  if (!bare.includes(":")) {
    return "hostMustBeIp";
  }
  const lower = bare.toLowerCase();
  if (lower === "::" || lower.startsWith("ff")) {
    return "hostRejected";
  }
  return null;
}

import { invalidResponse } from "./api/errors.ts";

export function requireHttpUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw invalidResponse();
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw invalidResponse();
  }
  return url.toString();
}

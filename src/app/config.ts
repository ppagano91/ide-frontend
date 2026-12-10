export function apiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL;
  if (typeof raw !== "string" || raw.trim() === "") {
    throw new Error("VITE_API_BASE_URL is required.");
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("VITE_API_BASE_URL must be an absolute URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("VITE_API_BASE_URL must use http or https.");
  }
  if (url.username || url.password) {
    throw new Error("VITE_API_BASE_URL must not include credentials.");
  }
  if (url.search || url.hash) {
    throw new Error("VITE_API_BASE_URL must not include a query or a fragment.");
  }
  if (url.pathname !== "/" && url.pathname !== "") {
    throw new Error("VITE_API_BASE_URL must not include a path.");
  }
  return url.origin;
}

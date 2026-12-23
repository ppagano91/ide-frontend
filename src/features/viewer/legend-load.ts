import { legendJsonUrl } from "./legend.ts";
import { parseLegendJson, type ParsedLegend } from "./legend-json.ts";

const cache = new Map<string, ParsedLegend | null>();

export function clearLegendJsonCache(): void {
  cache.clear();
}

export async function loadLegendJson(
  legendUrl: string,
  wmsUrl: string,
  signal?: AbortSignal,
): Promise<ParsedLegend | null> {
  const url = legendJsonUrl(legendUrl, wmsUrl);
  if (!url) {
    return null;
  }
  if (cache.has(url)) {
    return cache.get(url) ?? null;
  }
  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    return null;
  }
  if (!response.ok) {
    cache.set(url, null);
    return null;
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("json")) {
    cache.set(url, null);
    return null;
  }
  try {
    const payload: unknown = await response.json();
    const parsed = parseLegendJson(payload, wmsUrl);
    cache.set(url, parsed);
    return parsed;
  } catch {
    cache.set(url, null);
    return null;
  }
}

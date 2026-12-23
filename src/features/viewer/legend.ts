import { usableWmsUrl } from "./wms.ts";

export function usableLegendUrl(legendUrl: string, wmsUrl: string): string | null {
  const service = usableWmsUrl(wmsUrl);
  if (!service) {
    return null;
  }
  try {
    const legend = new URL(legendUrl);
    const base = new URL(service);
    if (legend.protocol !== "http:" && legend.protocol !== "https:") {
      return null;
    }
    if (legend.username || legend.password || legend.hash) {
      return null;
    }
    if (legend.origin !== base.origin) {
      return null;
    }
    const request = legend.searchParams.get("REQUEST") ?? legend.searchParams.get("request");
    if (request && request.toUpperCase() !== "GETLEGENDGRAPHIC") {
      return null;
    }
    if (request && request.toUpperCase() === "GETLEGENDGRAPHIC") {
      legend.searchParams.delete("width");
      legend.searchParams.delete("WIDTH");
      legend.searchParams.delete("height");
      legend.searchParams.delete("HEIGHT");
      legend.searchParams.set("WIDTH", "48");
      legend.searchParams.set("HEIGHT", "48");
    }
    return legend.toString();
  } catch {
    return null;
  }
}

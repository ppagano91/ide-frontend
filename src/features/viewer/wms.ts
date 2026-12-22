export const VIEWER_CRS = "EPSG:3857";

export function usableWmsUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    if (url.username || url.password) {
      return null;
    }
    return `${url.origin}${url.pathname}`;
  } catch {
    return null;
  }
}

export function wmsTileUrl(wmsUrl: string, qualifiedName: string): string | null {
  const base = usableWmsUrl(wmsUrl);
  const layer = qualifiedName.trim();
  if (!base || layer === "") {
    return null;
  }
  const params = new URLSearchParams({
    SERVICE: "WMS",
    VERSION: "1.1.1",
    REQUEST: "GetMap",
    LAYERS: layer,
    STYLES: "",
    FORMAT: "image/png",
    TRANSPARENT: "true",
    SRS: VIEWER_CRS,
    WIDTH: "256",
    HEIGHT: "256",
  });
  return `${base}?${params.toString()}&BBOX={bbox-epsg-3857}`;
}

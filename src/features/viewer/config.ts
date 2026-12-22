import { text } from "../../i18n/messages.ts";

export const DEFAULT_MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

export const initialMapView = {
  center: [-58.445, -34.615] as [number, number],
  zoom: 11,
};

export function mapLocale(): Record<string, string> {
  return {
    "Map.Title": text("viewerMap"),
    "NavigationControl.ZoomIn": text("viewerZoomIn"),
    "NavigationControl.ZoomOut": text("viewerZoomOut"),
    "NavigationControl.ResetBearing": text("viewerResetNorth"),
    "FullscreenControl.Enter": text("viewerFullscreen"),
    "FullscreenControl.Exit": text("viewerExitFullscreen"),
    "AttributionControl.ToggleAttribution": text("viewerToggleAttribution"),
  };
}

export function resolveMapStyleUrl(
  configured: string | undefined = import.meta.env.VITE_MAP_STYLE_URL,
): string | null {
  const value = configured?.trim() || DEFAULT_MAP_STYLE_URL;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }
    if (url.username || url.password) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

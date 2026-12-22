import type { BasemapChoice, ThemeChoice } from "../../preferences/storage.ts";
import type { MessageKey } from "../../i18n/messages.ts";
import { DEFAULT_MAP_STYLE_URL, resolveMapStyleUrl } from "./config.ts";

export const OPENFREEMAP_POSITRON_URL = "https://tiles.openfreemap.org/styles/positron";
export const OPENFREEMAP_DARK_URL = "https://tiles.openfreemap.org/styles/dark";

const MAPTILER_SATELLITE_STYLE = "https://api.maptiler.com/maps/satellite-v4/style.json";
const MAPTILER_TOPO_STYLE = "https://api.maptiler.com/maps/topo-v4/style.json";

export type BasemapId = Exclude<BasemapChoice, "auto">;

export type BasemapOption = {
  id: BasemapId;
  label: MessageKey;
  styleUrl: string;
};

function configuredStyleUrl(value: string | undefined): string | null {
  if (!value?.trim()) {
    return null;
  }
  return resolveMapStyleUrl(value);
}

function mapTilerStyleUrl(styleUrl: string, key: string | undefined): string | null {
  const trimmed = key?.trim();
  if (!trimmed) {
    return null;
  }
  return `${styleUrl}?key=${encodeURIComponent(trimmed)}`;
}

export function streetsStyleUrl(
  configured: string | undefined = import.meta.env.VITE_MAP_STYLE_URL,
): string | null {
  return resolveMapStyleUrl(configured);
}

export function availableBasemaps(
  env: {
    streets?: string;
    satellite?: string;
    topo?: string;
    mapTilerKey?: string;
  } = {
    streets: import.meta.env.VITE_MAP_STYLE_URL,
    satellite: import.meta.env.VITE_MAP_SATELLITE_STYLE_URL,
    topo: import.meta.env.VITE_MAP_TOPO_STYLE_URL,
    mapTilerKey: import.meta.env.VITE_MAPTILER_KEY,
  },
): BasemapOption[] {
  const streets = streetsStyleUrl(env.streets);
  if (!streets) {
    return [];
  }
  const options: BasemapOption[] = [
    { id: "streets", label: "basemapStreets", styleUrl: streets },
    { id: "light", label: "basemapLight", styleUrl: OPENFREEMAP_POSITRON_URL },
    { id: "dark", label: "basemapDark", styleUrl: OPENFREEMAP_DARK_URL },
  ];
  const satellite =
    configuredStyleUrl(env.satellite) ?? mapTilerStyleUrl(MAPTILER_SATELLITE_STYLE, env.mapTilerKey);
  const topo = configuredStyleUrl(env.topo) ?? mapTilerStyleUrl(MAPTILER_TOPO_STYLE, env.mapTilerKey);
  if (satellite) {
    options.push({ id: "satellite", label: "basemapSatellite", styleUrl: satellite });
  }
  if (topo) {
    options.push({ id: "topo", label: "basemapTopo", styleUrl: topo });
  }
  return options;
}

export function resolveBasemapChoice(
  choice: BasemapChoice | null,
  options: readonly BasemapOption[],
): BasemapChoice {
  if (!choice || choice === "auto") {
    return "auto";
  }
  return options.some((option) => option.id === choice) ? choice : "auto";
}

export function styleUrlForChoice(
  choice: BasemapChoice,
  theme: ThemeChoice,
  options: readonly BasemapOption[],
): string {
  const selected =
    choice === "auto" ? (theme === "dark" ? "dark" : "streets") : choice;
  return options.find((option) => option.id === selected)?.styleUrl ?? DEFAULT_MAP_STYLE_URL;
}

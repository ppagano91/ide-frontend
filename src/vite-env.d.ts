/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  readonly VITE_MAP_STYLE_URL?: string;
  readonly VITE_MAP_SATELLITE_STYLE_URL?: string;
  readonly VITE_MAP_TOPO_STYLE_URL?: string;
  readonly VITE_MAPTILER_KEY?: string;
}

declare module "*?worker&url" {
  const workerUrl: string;
  export default workerUrl;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

import { setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

let configured = false;

export function ensureMapWorker(): void {
  if (configured || import.meta.env.MODE === "test") {
    return;
  }
  setWorkerUrl(workerUrl);
  configured = true;
}

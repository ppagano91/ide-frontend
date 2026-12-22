import { FullscreenControl, NavigationControl, ScaleControl, type Map } from "maplibre-gl";

export function addMapControls(map: Map): void {
  map.addControl(new NavigationControl({ showCompass: true, visualizePitch: false }), "top-right");
  map.addControl(new FullscreenControl({ pseudo: true }), "top-right");
  map.addControl(new ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-left");
}

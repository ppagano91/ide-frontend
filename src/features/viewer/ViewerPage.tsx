import { useCallback, useMemo, useState } from "react";
import { text } from "../../i18n/messages.ts";
import { useMediaQuery } from "../../preferences/media.ts";
import {
  readBasemapChoice,
  writeBasemapChoice,
  type BasemapChoice,
} from "../../preferences/storage.ts";
import { useTheme } from "../../preferences/theme-state.ts";
import { BasemapControl } from "./BasemapControl.tsx";
import {
  availableBasemaps,
  resolveBasemapChoice,
  styleUrlForChoice,
} from "./basemaps.ts";
import { initialMapView } from "./config.ts";
import { LayerPanel, type ViewerLayer } from "./LayerPanel.tsx";
import { MapCanvas } from "./MapCanvas.tsx";

const catalogLayers: readonly ViewerLayer[] = [];

export function ViewerPage() {
  const narrow = useMediaQuery("(max-width: 760px)");
  const theme = useTheme();
  const basemaps = useMemo(() => availableBasemaps(), []);
  const [panelOpen, setPanelOpen] = useState(() => !narrow);
  const [basemapChoice, setBasemapChoice] = useState<BasemapChoice>(() =>
    resolveBasemapChoice(readBasemapChoice(), basemaps),
  );
  const [mapState, setMapState] = useState<"loading" | "ready" | "error">("loading");
  const [styleError, setStyleError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const styleUrl = basemaps.length > 0 ? styleUrlForChoice(basemapChoice, theme.choice, basemaps) : null;

  const handleReady = useCallback(() => {
    setMapState("ready");
  }, []);
  const handleError = useCallback(() => {
    setMapState("error");
  }, []);
  const handleStyleStart = useCallback(() => {
    setStyleError(false);
    setMapState("loading");
  }, []);
  const handleStyleError = useCallback(() => {
    setStyleError(true);
  }, []);

  return (
    <section className="viewer">
      <h1 className="sr-only">{text("viewerTitle")}</h1>
      <LayerPanel
        layers={catalogLayers}
        open={panelOpen}
        onToggle={() => setPanelOpen((current) => !current)}
      />
      <div className="viewer-map">
        {styleUrl ? (
          <MapCanvas
            key={attempt}
            styleUrl={styleUrl}
            center={initialMapView.center}
            zoom={initialMapView.zoom}
            layoutKey={panelOpen ? "open" : "closed"}
            onReady={handleReady}
            onError={handleError}
            onStyleStart={handleStyleStart}
            onStyleError={handleStyleError}
          />
        ) : null}
        {styleUrl ? (
          <BasemapControl
            choice={basemapChoice}
            options={basemaps}
            onChange={(choice) => {
              writeBasemapChoice(choice);
              setBasemapChoice(choice);
            }}
          />
        ) : null}
        {mapState === "loading" && styleUrl ? (
          <p className="viewer-status" role="status">
            {text(styleError ? "basemapStyleLoading" : "viewerMapLoading")}
          </p>
        ) : null}
        {!styleUrl || mapState === "error" ? (
          <div className="viewer-status" role="alert">
            <p>{styleUrl ? text("viewerMapError") : text("viewerStyleInvalid")}</p>
            {styleUrl ? (
              <button
                type="button"
                className="button"
                onClick={() => {
                  setMapState("loading");
                  setAttempt((current) => current + 1);
                }}
              >
                {text("retry")}
              </button>
            ) : null}
          </div>
        ) : null}
        {styleError && mapState !== "error" ? (
          <p className="viewer-status" role="alert">
            {text("basemapStyleError")}
          </p>
        ) : null}
      </div>
    </section>
  );
}

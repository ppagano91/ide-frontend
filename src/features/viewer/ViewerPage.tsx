import { useCallback, useState } from "react";
import { text } from "../../i18n/messages.ts";
import { useMediaQuery } from "../../preferences/media.ts";
import { initialMapView, resolveMapStyleUrl } from "./config.ts";
import { LayerPanel, type ViewerLayer } from "./LayerPanel.tsx";
import { MapCanvas } from "./MapCanvas.tsx";

const catalogLayers: readonly ViewerLayer[] = [];

export function ViewerPage() {
  const narrow = useMediaQuery("(max-width: 760px)");
  const [panelOpen, setPanelOpen] = useState(() => !narrow);
  const [mapState, setMapState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const styleUrl = resolveMapStyleUrl();

  const handleReady = useCallback(() => {
    setMapState("ready");
  }, []);
  const handleError = useCallback(() => {
    setMapState("error");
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
          />
        ) : null}
        {mapState === "loading" && styleUrl ? (
          <p className="viewer-status" role="status">
            {text("viewerMapLoading")}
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
      </div>
    </section>
  );
}

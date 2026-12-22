import { useCallback, useEffect, useMemo, useState } from "react";
import { text } from "../../i18n/messages.ts";
import { useMediaQuery } from "../../preferences/media.ts";
import {
  readBasemapChoice,
  writeBasemapChoice,
  type BasemapChoice,
} from "../../preferences/storage.ts";
import { useTheme } from "../../preferences/theme-state.ts";
import { ApiError, isAbortError, isApiError } from "../../services/api/errors.ts";
import { BasemapControl } from "./BasemapControl.tsx";
import {
  availableBasemaps,
  resolveBasemapChoice,
  styleUrlForChoice,
} from "./basemaps.ts";
import { initialMapView } from "./config.ts";
import { loadViewerLayers, type ViewerPublication } from "./api.ts";
import { LayerPanel, type LayerRuntime } from "./LayerPanel.tsx";
import { MapCanvas } from "./MapCanvas.tsx";
import { overlayId, type MapOverlay } from "./overlays.ts";
import { wmsTileUrl } from "./wms.ts";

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
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [catalogState, setCatalogState] = useState<"loading" | "ready" | "error">("loading");
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [layers, setLayers] = useState<ViewerPublication[]>([]);
  const [visibleIds, setVisibleIds] = useState<ReadonlySet<number>>(() => new Set());
  const [runtime, setRuntime] = useState<ReadonlyMap<number, LayerRuntime>>(() => new Map());
  const styleUrl = basemaps.length > 0 ? styleUrlForChoice(basemapChoice, theme.choice, basemaps) : null;

  useEffect(() => {
    const controller = new AbortController();
    loadViewerLayers(controller.signal)
      .then((items) => {
        setLayers(items);
        setVisibleIds((current) => {
          const next = new Set<number>();
          for (const item of items) {
            if (current.has(item.id) && item.crsSupported) {
              next.add(item.id);
            }
          }
          return next;
        });
        setRuntime((current) => {
          const next = new Map<number, LayerRuntime>();
          for (const item of items) {
            const previous = current.get(item.id);
            if (previous) {
              next.set(item.id, previous);
            }
          }
          return next;
        });
        setCatalogError(null);
        setCatalogState("ready");
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setLayers([]);
        setVisibleIds(new Set());
        setRuntime(new Map());
        setCatalogError(catalogMessage(error));
        setCatalogState("error");
      });
    return () => controller.abort();
  }, [catalogAttempt]);

  const overlays = useMemo(() => {
    const items: MapOverlay[] = [];
    for (const layer of layers) {
      if (!visibleIds.has(layer.id) || !layer.crsSupported) {
        continue;
      }
      const tiles = wmsTileUrl(layer.wmsUrl, layer.qualifiedName);
      if (!tiles) {
        continue;
      }
      items.push({ id: overlayId(layer.id), tiles });
    }
    return items;
  }, [layers, visibleIds]);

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
  const handleOverlayStatus = useCallback((publicationId: number, status: LayerRuntime) => {
    setRuntime((current) => {
      if (current.get(publicationId) === status) {
        return current;
      }
      const next = new Map(current);
      next.set(publicationId, status);
      return next;
    });
  }, []);

  return (
    <section className="viewer">
      <h1 className="sr-only">{text("viewerTitle")}</h1>
      <LayerPanel
        layers={layers}
        open={panelOpen}
        catalogState={catalogState}
        catalogError={catalogError}
        visibleIds={visibleIds}
        runtime={runtime}
        onToggle={() => setPanelOpen((current) => !current)}
        onRetry={() => {
          setCatalogState("loading");
          setCatalogError(null);
          setCatalogAttempt((current) => current + 1);
        }}
        onVisibility={(id, visible) => {
          setVisibleIds((current) => {
            const next = new Set(current);
            if (visible) {
              next.add(id);
            } else {
              next.delete(id);
            }
            return next;
          });
          setRuntime((current) => {
            const next = new Map(current);
            if (visible) {
              next.set(id, "loading");
            } else {
              next.delete(id);
            }
            return next;
          });
        }}
      />
      <div className="viewer-map">
        {styleUrl ? (
          <MapCanvas
            key={attempt}
            styleUrl={styleUrl}
            center={initialMapView.center}
            zoom={initialMapView.zoom}
            layoutKey={panelOpen ? "open" : "closed"}
            overlays={overlays}
            onReady={handleReady}
            onError={handleError}
            onStyleStart={handleStyleStart}
            onStyleError={handleStyleError}
            onOverlayStatus={handleOverlayStatus}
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

function catalogMessage(error: unknown): string {
  if (isApiError(error) && error.code === "viewer_wms_unavailable") {
    return text("viewerLayersServiceError");
  }
  if (error instanceof ApiError && error.kind === "network") {
    return text("viewerLayersNetworkError");
  }
  return text("viewerLayersError");
}

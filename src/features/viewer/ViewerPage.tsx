import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import {
  FeatureInfoError,
  featureInfoUrl,
  formatCoordinateCopy,
  INFO_FORMAT_JSON,
  queryFeatureInfo,
  viewIsQueryable,
  type LayerQueryResult,
  type MapQuerySnapshot,
} from "./feature-info.ts";
import { FeatureInfoPanel } from "./FeatureInfoPanel.tsx";
import { LayerPanel, type LayerRuntime } from "./LayerPanel.tsx";
import { MapCanvas } from "./MapCanvas.tsx";
import { MapContextMenu } from "./MapContextMenu.tsx";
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
  const [menu, setMenu] = useState<MapQuerySnapshot | null>(null);
  const [infoState, setInfoState] = useState<"closed" | "loading" | "ready" | "error">("closed");
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [infoResults, setInfoResults] = useState<LayerQueryResult[]>([]);
  const [infoSnapshot, setInfoSnapshot] = useState<MapQuerySnapshot | null>(null);
  const [featureIndex, setFeatureIndex] = useState(0);
  const queryAbortRef = useRef<AbortController | null>(null);
  const queryGenerationRef = useRef(0);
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

  useEffect(() => {
    return () => {
      queryGenerationRef.current += 1;
      queryAbortRef.current?.abort();
    };
  }, []);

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

  const queryableLayers = useMemo(
    () =>
      layers.filter(
        (layer) =>
          visibleIds.has(layer.id) &&
          layer.crsSupported &&
          layer.queryable &&
          layer.infoFormats.includes(INFO_FORMAT_JSON),
      ),
    [layers, visibleIds],
  );

  const closeMenu = useCallback(() => {
    setMenu(null);
  }, []);

  const cancelQuery = useCallback(() => {
    queryGenerationRef.current += 1;
    queryAbortRef.current?.abort();
    queryAbortRef.current = null;
  }, []);

  const handleReady = useCallback(() => {
    setMapState("ready");
  }, []);
  const handleError = useCallback(() => {
    setMapState("error");
  }, []);
  const handleStyleStart = useCallback(() => {
    setStyleError(false);
    setMapState("loading");
    setMenu(null);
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
  const handleQueryPoint = useCallback((snapshot: MapQuerySnapshot) => {
    setMenu(snapshot);
  }, []);
  const handleMapInteract = useCallback(() => {
    setMenu(null);
  }, []);

  async function runQuery(snapshot: MapQuerySnapshot, targets: readonly ViewerPublication[]) {
    cancelQuery();
    const generation = queryGenerationRef.current + 1;
    queryGenerationRef.current = generation;
    const controller = new AbortController();
    queryAbortRef.current = controller;
    setInfoState("loading");
    setInfoMessage(null);
    setInfoResults([]);
    setInfoSnapshot(snapshot);
    setFeatureIndex(0);
    if (!viewIsQueryable(snapshot.bearing, snapshot.pitch)) {
      setInfoState("error");
      setInfoMessage(text("viewerFeatureInfoView"));
      return;
    }
    if (targets.length === 0) {
      setInfoState("error");
      setInfoMessage(text("viewerMoreInfoDisabled"));
      return;
    }
    const results = await Promise.all(
      targets.map(async (layer) => {
        const url = featureInfoUrl(layer.wmsUrl, layer.qualifiedName, snapshot);
        if (!url) {
          return {
            publicationId: layer.id,
            datasetTitle: layer.datasetTitle,
            features: [],
            error: text("viewerFeatureInfoError"),
          } satisfies LayerQueryResult;
        }
        try {
          const features = await queryFeatureInfo(url, controller.signal);
          return {
            publicationId: layer.id,
            datasetTitle: layer.datasetTitle,
            features,
            error: null,
          } satisfies LayerQueryResult;
        } catch (error) {
          if (isAbortError(error) || (error instanceof Error && error.name === "AbortError")) {
            throw error;
          }
          return {
            publicationId: layer.id,
            datasetTitle: layer.datasetTitle,
            features: [],
            error: featureInfoMessage(error),
          } satisfies LayerQueryResult;
        }
      }),
    ).catch((error: unknown) => {
      if (isAbortError(error) || (error instanceof Error && error.name === "AbortError")) {
        return null;
      }
      throw error;
    });
    if (results === null || generation !== queryGenerationRef.current) {
      return;
    }
    setInfoResults(results);
    setInfoState("ready");
  }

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
          cancelQuery();
          if (infoState === "loading") {
            setInfoState("closed");
          }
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
            onQueryPoint={handleQueryPoint}
            onMapInteract={handleMapInteract}
          />
        ) : null}
        {menu ? (
          <MapContextMenu
            snapshot={menu}
            canQuery={queryableLayers.length > 0}
            onCopy={() => {
              void navigator.clipboard.writeText(formatCoordinateCopy(menu.lat, menu.lng)).catch(() => undefined);
            }}
            onMoreInfo={() => {
              const snapshot = menu;
              setMenu(null);
              void runQuery(snapshot, queryableLayers);
            }}
            onClose={closeMenu}
          />
        ) : null}
        {infoState !== "closed" ? (
          <FeatureInfoPanel
            state={infoState}
            results={infoResults}
            message={infoMessage}
            snapshot={infoSnapshot}
            featureIndex={featureIndex}
            onFeatureIndex={setFeatureIndex}
            onCopy={() => {
              if (!infoSnapshot) {
                return;
              }
              void navigator.clipboard
                .writeText(formatCoordinateCopy(infoSnapshot.lat, infoSnapshot.lng))
                .catch(() => undefined);
            }}
            onClose={() => {
              cancelQuery();
              setInfoState("closed");
            }}
          />
        ) : null}
        {styleUrl ? (
          <BasemapControl
            choice={basemapChoice}
            options={basemaps}
            onChange={(choice) => {
              writeBasemapChoice(choice);
              setBasemapChoice(choice);
              setMenu(null);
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

function featureInfoMessage(error: unknown): string {
  if (error instanceof FeatureInfoError && error.kind === "network") {
    return text("viewerFeatureInfoNetwork");
  }
  return text("viewerFeatureInfoError");
}

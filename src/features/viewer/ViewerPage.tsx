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
import { geographicExtent, paddedExtent } from "./extent.ts";
import {
  FeatureInfoError,
  featureInfoUrl,
  INFO_FORMAT_JSON,
  queryFeatureInfo,
  viewIsQueryable,
  type LayerQueryResult,
  type MapQuerySnapshot,
} from "./feature-info.ts";
import { FeatureInfoPanel } from "./FeatureInfoPanel.tsx";
import { LayerOptions } from "./LayerOptions.tsx";
import { LayerPanel, type LayerRuntime } from "./LayerPanel.tsx";
import { LegendPanel } from "./LegendPanel.tsx";
import { MapCanvas, type MapFitTarget } from "./MapCanvas.tsx";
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
  const [layerOrder, setLayerOrder] = useState<number[]>([]);
  const [opacity, setOpacity] = useState<ReadonlyMap<number, number>>(() => new Map());
  const [openLayerId, setOpenLayerId] = useState<number | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [extentMessage, setExtentMessage] = useState<string | null>(null);
  const [fitTarget, setFitTarget] = useState<MapFitTarget | null>(null);
  const fitTokenRef = useRef(0);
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
    if (narrow && panelOpen && legendOpen) {
      // oxlint-disable-next-line react/set-state-in-effect
      setLegendOpen(false);
    }
  }, [legendOpen, narrow, panelOpen]);

  useEffect(() => {
    const controller = new AbortController();
    loadViewerLayers(controller.signal)
      .then((items) => {
        setLayers(items);
        setLayerOrder((current) => mergeLayerOrder(current, items));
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
        setOpacity((current) => {
          const next = new Map<number, number>();
          for (const item of items) {
            next.set(item.id, current.get(item.id) ?? 1);
          }
          return next;
        });
        setOpenLayerId((current) =>
          current !== null && items.some((item) => item.id === current) ? current : null,
        );
        setCatalogError(null);
        setCatalogState("ready");
      })
      .catch((error: unknown) => {
        if (isAbortError(error)) {
          return;
        }
        setLayers([]);
        setLayerOrder([]);
        setVisibleIds(new Set());
        setRuntime(new Map());
        setOpacity(new Map());
        setOpenLayerId(null);
        setLegendOpen(false);
        setExtentMessage(null);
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

  const orderedLayers = useMemo(() => {
    const byId = new Map(layers.map((layer) => [layer.id, layer]));
    return layerOrder.flatMap((id) => {
      const layer = byId.get(id);
      return layer ? [layer] : [];
    });
  }, [layerOrder, layers]);

  const overlays = useMemo(() => {
    const items: MapOverlay[] = [];
    for (const layer of [...orderedLayers].reverse()) {
      if (!visibleIds.has(layer.id) || !layer.crsSupported) {
        continue;
      }
      const tiles = wmsTileUrl(layer.wmsUrl, layer.qualifiedName);
      if (!tiles) {
        continue;
      }
      items.push({
        id: overlayId(layer.id),
        tiles,
        opacity: opacity.get(layer.id) ?? 1,
      });
    }
    return items;
  }, [opacity, orderedLayers, visibleIds]);

  const legendLayers = useMemo(
    () =>
      orderedLayers.filter(
        (layer) => visibleIds.has(layer.id) && layer.crsSupported && layer.legendUrl !== null,
      ),
    [orderedLayers, visibleIds],
  );

  const optionsLayer = orderedLayers.find((layer) => layer.id === openLayerId) ?? null;
  const optionsIndex = optionsLayer
    ? orderedLayers.findIndex((layer) => layer.id === optionsLayer.id)
    : -1;

  const queryableLayers = useMemo(
    () =>
      orderedLayers.filter(
        (layer) =>
          visibleIds.has(layer.id) &&
          layer.crsSupported &&
          layer.queryable &&
          layer.infoFormats.includes(INFO_FORMAT_JSON),
      ),
    [orderedLayers, visibleIds],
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
        layers={orderedLayers}
        open={panelOpen}
        catalogState={catalogState}
        catalogError={catalogError}
        visibleIds={visibleIds}
        runtime={runtime}
        openLayerId={openLayerId}
        onToggle={() => {
          setPanelOpen((current) => {
            const next = !current;
            if (narrow && next) {
              setLegendOpen(false);
            }
            return next;
          });
        }}
        onRetry={() => {
          setCatalogState("loading");
          setCatalogError(null);
          setCatalogAttempt((current) => current + 1);
        }}
        onOpenLayer={(id) => {
          setOpenLayerId(id);
          setExtentMessage(null);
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
            fitTarget={fitTarget}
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
            onClose={() => {
              cancelQuery();
              setInfoState("closed");
            }}
          />
        ) : null}
        {styleUrl ? (
          <LegendPanel
            layers={legendLayers}
            open={legendOpen}
            onToggle={() => {
              setLegendOpen((current) => {
                const next = !current;
                if (narrow && next) {
                  setPanelOpen(false);
                }
                return next;
              });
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
      {optionsLayer ? (
        <LayerOptions
          layer={optionsLayer}
          opacity={opacity.get(optionsLayer.id) ?? 1}
          canMoveUp={optionsIndex > 0}
          canMoveDown={optionsIndex >= 0 && optionsIndex < orderedLayers.length - 1}
          extentMessage={extentMessage}
          onOpacity={(value) => {
            setOpacity((current) => {
              const next = new Map(current);
              next.set(optionsLayer.id, Math.min(1, Math.max(0, value)));
              return next;
            });
          }}
          onMoveUp={() => {
            setLayerOrder((current) => moveLayer(current, optionsLayer.id, "up"));
          }}
          onMoveDown={() => {
            setLayerOrder((current) => moveLayer(current, optionsLayer.id, "down"));
          }}
          onZoom={() => {
            const extent = geographicExtent(optionsLayer.extent, optionsLayer.extentCrs);
            if (!extent) {
              setExtentMessage(text("layerExtentMissing"));
              return;
            }
            setExtentMessage(null);
            fitTokenRef.current += 1;
            setFitTarget({
              extent: paddedExtent(extent),
              padding: fitPadding(narrow, panelOpen, infoState !== "closed"),
              token: fitTokenRef.current,
            });
          }}
          onClose={() => {
            setOpenLayerId(null);
            setExtentMessage(null);
          }}
        />
      ) : null}
    </section>
  );
}

function mergeLayerOrder(current: readonly number[], items: readonly ViewerPublication[]): number[] {
  const ids = items.map((item) => item.id);
  if (current.length === 0) {
    return ids;
  }
  const known = new Set(ids);
  const kept = current.filter((id) => known.has(id));
  const added = ids.filter((id) => !kept.includes(id));
  return [...kept, ...added];
}

function moveLayer(order: readonly number[], id: number, direction: "up" | "down"): number[] {
  const index = order.indexOf(id);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= order.length) {
    return [...order];
  }
  const next = [...order];
  const current = next[index];
  const swap = next[target];
  if (current === undefined || swap === undefined) {
    return next;
  }
  next[index] = swap;
  next[target] = current;
  return next;
}

function fitPadding(
  narrow: boolean,
  panelOpen: boolean,
  infoOpen: boolean,
): { top: number; right: number; bottom: number; left: number } {
  return {
    top: 48,
    right: infoOpen ? 56 : 48,
    bottom: 48,
    left: narrow && panelOpen ? 56 : 48,
  };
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

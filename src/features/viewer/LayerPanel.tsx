import {
  ChevronDown,
  ChevronRight,
  LoaderCircle,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { useState } from "react";
import { IconButton } from "../../components/IconButton.tsx";
import { text } from "../../i18n/messages.ts";
import type { ViewerPublication } from "./api.ts";
import { LayerActions } from "./LayerActions.tsx";
import { LayerLegend } from "./LayerLegend.tsx";

export type LayerRuntime = "idle" | "loading" | "ready" | "error";

export function LayerPanel({
  layers,
  open,
  catalogState,
  catalogError,
  visibleIds,
  runtime,
  openLayerId,
  extentMessageId,
  extentMessage,
  onToggle,
  onRetry,
  onVisibility,
  onOpenLayer,
  onMoveUp,
  onMoveDown,
  onZoom,
}: {
  layers: readonly ViewerPublication[];
  open: boolean;
  catalogState: "loading" | "ready" | "error";
  catalogError: string | null;
  visibleIds: ReadonlySet<number>;
  runtime: ReadonlyMap<number, LayerRuntime>;
  openLayerId: number | null;
  extentMessageId: number | null;
  extentMessage: string | null;
  onToggle: () => void;
  onRetry: () => void;
  onVisibility: (id: number, visible: boolean) => void;
  onOpenLayer: (id: number) => void;
  onMoveUp: (id: number) => void;
  onMoveDown: (id: number) => void;
  onZoom: (id: number) => void;
}) {
  return (
    <aside className={open ? "layer-panel" : "layer-panel is-collapsed"} aria-label={text("viewerLayers")}>
      <div className="layer-panel-bar">
        {open ? <h2>{text("viewerLayers")}</h2> : <h2 className="sr-only">{text("viewerLayers")}</h2>}
        <div className="layer-panel-actions">
          {open ? (
            <IconButton label={text("retryViewerLayers")} onClick={onRetry}>
              <RefreshCw aria-hidden="true" size={18} />
            </IconButton>
          ) : null}
          <IconButton label={open ? text("closeLayerPanel") : text("openLayerPanel")} onClick={onToggle}>
            {open ? (
              <PanelLeftClose aria-hidden="true" size={18} />
            ) : (
              <PanelLeftOpen aria-hidden="true" size={18} />
            )}
          </IconButton>
        </div>
      </div>
      {open ? (
        <LayerPanelBody
          layers={layers}
          catalogState={catalogState}
          catalogError={catalogError}
          visibleIds={visibleIds}
          runtime={runtime}
          openLayerId={openLayerId}
          extentMessageId={extentMessageId}
          extentMessage={extentMessage}
          onRetry={onRetry}
          onVisibility={onVisibility}
          onOpenLayer={onOpenLayer}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
          onZoom={onZoom}
        />
      ) : null}
    </aside>
  );
}

function LayerPanelBody({
  layers,
  catalogState,
  catalogError,
  visibleIds,
  runtime,
  openLayerId,
  extentMessageId,
  extentMessage,
  onRetry,
  onVisibility,
  onOpenLayer,
  onMoveUp,
  onMoveDown,
  onZoom,
}: {
  layers: readonly ViewerPublication[];
  catalogState: "loading" | "ready" | "error";
  catalogError: string | null;
  visibleIds: ReadonlySet<number>;
  runtime: ReadonlyMap<number, LayerRuntime>;
  openLayerId: number | null;
  extentMessageId: number | null;
  extentMessage: string | null;
  onRetry: () => void;
  onVisibility: (id: number, visible: boolean) => void;
  onOpenLayer: (id: number) => void;
  onMoveUp: (id: number) => void;
  onMoveDown: (id: number) => void;
  onZoom: (id: number) => void;
}) {
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<number>>(() => new Set());
  const [actionsId, setActionsId] = useState<number | null>(null);

  if (catalogState === "loading") {
    return (
      <p className="layer-panel-empty" role="status">
        {text("viewerLayersLoading")}
      </p>
    );
  }
  if (catalogState === "error") {
    return (
      <div className="layer-panel-error" role="alert">
        <p>{catalogError ?? text("viewerLayersError")}</p>
        <button type="button" className="button" onClick={onRetry}>
          {text("retry")}
        </button>
      </div>
    );
  }
  if (layers.length === 0) {
    return <p className="layer-panel-empty">{text("viewerLayersEmpty")}</p>;
  }
  return (
    <ul className="layer-list">
      {layers.map((layer, index) => {
        const state = runtime.get(layer.id) ?? "idle";
        const checked = visibleIds.has(layer.id);
        const optionsOpen = openLayerId === layer.id;
        const legendAvailable = checked && layer.crsSupported && layer.legendUrl !== null;
        const legendOpen = legendAvailable && expandedIds.has(layer.id);
        return (
          <li key={layer.id} className="layer-item">
            <div className="layer-item-row">
              <label className="layer-toggle" title={layer.description ?? undefined}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!layer.crsSupported}
                  onChange={(event) => onVisibility(layer.id, event.target.checked)}
                />
                <span>{layer.datasetTitle}</span>
              </label>
              <div className="layer-item-tools">
                {state === "loading" ? (
                  <LoaderCircle
                    className="layer-spinner"
                    aria-label={text("viewerLayerLoading")}
                    size={14}
                  />
                ) : null}
                <LayerActions
                  open={actionsId === layer.id}
                  canMoveUp={index > 0}
                  canMoveDown={index < layers.length - 1}
                  onToggle={() => setActionsId((current) => (current === layer.id ? null : layer.id))}
                  onMoveUp={() => onMoveUp(layer.id)}
                  onMoveDown={() => onMoveDown(layer.id)}
                  onZoom={() => onZoom(layer.id)}
                />
                <IconButton
                  className={optionsOpen ? "compact is-selected" : "compact"}
                  label={text("layerOptions")}
                  aria-haspopup="dialog"
                  aria-expanded={optionsOpen}
                  onClick={() => onOpenLayer(layer.id)}
                >
                  <SlidersHorizontal aria-hidden="true" size={16} />
                </IconButton>
              </div>
            </div>
            {legendAvailable ? (
              <div className="layer-legend-block">
                <button
                  type="button"
                  className="layer-legend-toggle"
                  aria-expanded={legendOpen}
                  onClick={() => {
                    setExpandedIds((current) => {
                      const next = new Set(current);
                      if (next.has(layer.id)) {
                        next.delete(layer.id);
                      } else {
                        next.add(layer.id);
                      }
                      return next;
                    });
                  }}
                >
                  {legendOpen ? (
                    <ChevronDown aria-hidden="true" size={14} />
                  ) : (
                    <ChevronRight aria-hidden="true" size={14} />
                  )}
                  <span>{text("layerLegend")}</span>
                </button>
                {legendOpen ? <LayerLegend layer={layer} /> : null}
              </div>
            ) : null}
            {!layer.crsSupported ? (
              <p className="layer-item-note">{text("viewerLayerCrs")}</p>
            ) : null}
            {state === "error" ? <p className="layer-item-note">{text("viewerLayerError")}</p> : null}
            {extentMessageId === layer.id && extentMessage ? (
              <p className="layer-item-note">{extentMessage}</p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

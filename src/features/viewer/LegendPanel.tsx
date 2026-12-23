import { ChevronDown, ChevronRight, ListTree, X } from "lucide-react";
import { useState } from "react";
import { IconButton } from "../../components/IconButton.tsx";
import { text } from "../../i18n/messages.ts";
import type { ViewerPublication } from "./api.ts";

export function LegendPanel({
  layers,
  open,
  onToggle,
}: {
  layers: readonly ViewerPublication[];
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="legend-control">
      <IconButton
        className={open ? "is-selected" : undefined}
        label={text("viewerLegends")}
        aria-expanded={open}
        onClick={onToggle}
      >
        <ListTree aria-hidden="true" size={18} />
      </IconButton>
      {open ? <LegendPanelBody layers={layers} onClose={onToggle} /> : null}
    </div>
  );
}

function LegendPanelBody({
  layers,
  onClose,
}: {
  layers: readonly ViewerPublication[];
  onClose: () => void;
}) {
  const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<number>>(() => new Set());
  return (
    <aside className="legend-panel" aria-label={text("viewerLegends")}>
      <div className="legend-panel-bar">
        <h2>{text("viewerLegends")}</h2>
        <IconButton className="compact" label={text("closeLegendPanel")} onClick={onClose}>
          <X aria-hidden="true" size={16} />
        </IconButton>
      </div>
      {layers.length === 0 ? (
        <p className="layer-panel-empty">{text("viewerLegendsEmpty")}</p>
      ) : (
        <ul className="legend-list">
          {layers.map((layer) => {
            const expanded = !collapsedIds.has(layer.id);
            return (
              <li key={layer.id} className="legend-item">
                <button
                  type="button"
                  className="legend-toggle"
                  aria-expanded={expanded}
                  onClick={() => {
                    setCollapsedIds((current) => {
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
                  {expanded ? (
                    <ChevronDown aria-hidden="true" size={16} />
                  ) : (
                    <ChevronRight aria-hidden="true" size={16} />
                  )}
                  <span>{layer.datasetTitle}</span>
                </button>
                {expanded && layer.legendUrl ? <LegendImage layer={layer} /> : null}
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}

function LegendImage({ layer }: { layer: ViewerPublication }) {
  const [failed, setFailed] = useState(false);
  if (failed || !layer.legendUrl) {
    return <p className="layer-item-note">{text("layerLegendError")}</p>;
  }
  return (
    <img
      className="layer-legend"
      src={layer.legendUrl}
      alt={`${text("layerLegend")} ${layer.datasetTitle}`}
      onError={() => setFailed(true)}
    />
  );
}

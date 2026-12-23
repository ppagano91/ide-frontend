import { ChevronDown, ChevronUp, Scan } from "lucide-react";
import { useState } from "react";
import { IconButton } from "../../components/IconButton.tsx";
import { text } from "../../i18n/messages.ts";
import type { ViewerPublication } from "./api.ts";

export function LayerOptions({
  layer,
  opacity,
  canMoveUp,
  canMoveDown,
  extentMessage,
  onOpacity,
  onMoveUp,
  onMoveDown,
  onZoom,
}: {
  layer: ViewerPublication;
  opacity: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  extentMessage: string | null;
  onOpacity: (value: number) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onZoom: () => void;
}) {
  const [legendState, setLegendState] = useState<"idle" | "ready" | "error">("idle");
  const percent = Math.round(opacity * 100);
  return (
    <div className="layer-options">
      <div className="layer-options-row">
        <label className="layer-opacity">
          <span className="sr-only">{text("layerOpacity")}</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-label={text("layerOpacity")}
            onChange={(event) => onOpacity(Number(event.target.value) / 100)}
          />
          <span aria-hidden="true">{percent}%</span>
        </label>
        <div className="layer-options-actions">
          <IconButton
            className="compact"
            label={text("layerMoveUp")}
            disabled={!canMoveUp}
            onClick={onMoveUp}
          >
            <ChevronUp aria-hidden="true" size={16} />
          </IconButton>
          <IconButton
            className="compact"
            label={text("layerMoveDown")}
            disabled={!canMoveDown}
            onClick={onMoveDown}
          >
            <ChevronDown aria-hidden="true" size={16} />
          </IconButton>
          <IconButton className="compact" label={text("layerZoom")} onClick={onZoom}>
            <Scan aria-hidden="true" size={16} />
          </IconButton>
        </div>
      </div>
      {layer.legendUrl && legendState !== "error" ? (
        <img
          className="layer-legend"
          src={layer.legendUrl}
          alt={`${text("layerLegend")} ${layer.datasetTitle}`}
          onLoad={() => setLegendState("ready")}
          onError={() => setLegendState("error")}
        />
      ) : (
        <p className="layer-item-note">
          {legendState === "error" ? text("layerLegendError") : text("layerLegendMissing")}
        </p>
      )}
      {extentMessage ? <p className="layer-item-note">{extentMessage}</p> : null}
    </div>
  );
}

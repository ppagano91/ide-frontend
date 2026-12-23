import { useEffect, useState } from "react";
import { text } from "../../i18n/messages.ts";
import type { ViewerPublication } from "./api.ts";
import { legendJsonUrl } from "./legend.ts";
import type { LegendGraphic, LegendMarkName, LegendRule, LegendSymbolizer, ParsedLegend } from "./legend-json.ts";
import { loadLegendJson } from "./legend-load.ts";

export function LayerLegend({ layer }: { layer: ViewerPublication }) {
  const jsonUrl = layer.legendUrl ? legendJsonUrl(layer.legendUrl, layer.wmsUrl) : null;
  const [legend, setLegend] = useState<ParsedLegend | null>(null);
  const [mode, setMode] = useState<"loading" | "json" | "png">(jsonUrl ? "loading" : "png");
  const [pngFailed, setPngFailed] = useState(false);

  useEffect(() => {
    if (!layer.legendUrl || !jsonUrl) {
      return;
    }
    const controller = new AbortController();
    loadLegendJson(layer.legendUrl, layer.wmsUrl, controller.signal)
      .then((parsed) => {
        if (controller.signal.aborted) {
          return;
        }
        if (parsed) {
          setLegend(parsed);
          setMode("json");
          return;
        }
        setMode("png");
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }
        setMode("png");
      });
    return () => controller.abort();
  }, [jsonUrl, layer.legendUrl, layer.wmsUrl]);

  if (!layer.legendUrl) {
    return null;
  }
  if (mode === "loading") {
    return null;
  }
  if (mode === "json" && legend) {
    return <LegendRules legend={legend} title={layer.datasetTitle} onImageError={() => setMode("png")} />;
  }
  if (pngFailed) {
    return <p className="layer-item-note">{text("layerLegendError")}</p>;
  }
  return (
    <img
      className="layer-legend"
      src={layer.legendUrl}
      alt={`${text("layerLegend")} ${layer.datasetTitle}`}
      onError={() => setPngFailed(true)}
    />
  );
}

function LegendRules({
  legend,
  title,
  onImageError,
}: {
  legend: ParsedLegend;
  title: string;
  onImageError: () => void;
}) {
  return (
    <ul className="layer-legend-rules" aria-label={`${text("layerLegend")} ${title}`}>
      {legend.rules.map((rule, index) => (
        <li key={`${rule.name ?? "rule"}-${index}`} className="layer-legend-rule">
          <LegendSymbolizers symbolizers={rule.symbolizers} onImageError={onImageError} />
          {ruleLabel(rule) ? <span>{ruleLabel(rule)}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function ruleLabel(rule: LegendRule): string | null {
  return rule.title ?? rule.name;
}

function LegendSymbolizers({
  symbolizers,
  onImageError,
}: {
  symbolizers: readonly LegendSymbolizer[];
  onImageError: () => void;
}) {
  return (
    <span className="layer-legend-symbols">
      {symbolizers.map((symbolizer, index) => (
        <LegendSymbol key={`${symbolizer.kind}-${index}`} symbolizer={symbolizer} onImageError={onImageError} />
      ))}
    </span>
  );
}

function LegendSymbol({
  symbolizer,
  onImageError,
}: {
  symbolizer: LegendSymbolizer;
  onImageError: () => void;
}) {
  if (symbolizer.kind === "point") {
    return (
      <span className="layer-legend-swatch" style={{ opacity: symbolizer.opacity }}>
        {symbolizer.graphics.map((graphic, index) => (
          <LegendGraphicView
            key={index}
            graphic={graphic}
            size={Math.max(10, Math.min(symbolizer.size, 22))}
            rotation={symbolizer.rotation}
            onImageError={onImageError}
          />
        ))}
      </span>
    );
  }
  if (symbolizer.kind === "line") {
    return (
      <span className="layer-legend-swatch">
        <svg className="layer-legend-line" viewBox="0 0 28 16" aria-hidden="true">
          {symbolizer.stroke ? (
            <line
              x1="2"
              y1="8"
              x2="26"
              y2="8"
              stroke={symbolizer.stroke}
              strokeWidth={Math.max(1, Math.min(symbolizer.strokeWidth, 6))}
              strokeOpacity={symbolizer.strokeOpacity}
              strokeDasharray={symbolizer.dasharray ?? undefined}
              strokeLinecap="butt"
            />
          ) : null}
        </svg>
        {symbolizer.graphicStroke?.map((graphic, index) => (
          <LegendGraphicView
            key={index}
            graphic={graphic}
            size={12}
            rotation={0}
            onImageError={onImageError}
          />
        ))}
      </span>
    );
  }
  return (
    <span
      className="layer-legend-polygon"
      style={{
        background: symbolizer.fill ?? "transparent",
        opacity: symbolizer.fill ? symbolizer.fillOpacity : 1,
        borderColor: symbolizer.stroke ?? "transparent",
        borderWidth: symbolizer.stroke ? Math.max(1, Math.min(symbolizer.strokeWidth, 4)) : 0,
        borderStyle: "solid",
      }}
    >
      {symbolizer.graphicFill?.map((graphic, index) => (
        <LegendGraphicView key={`fill-${index}`} graphic={graphic} size={10} rotation={0} onImageError={onImageError} />
      ))}
      {symbolizer.graphicStroke?.map((graphic, index) => (
        <LegendGraphicView
          key={`stroke-${index}`}
          graphic={graphic}
          size={10}
          rotation={0}
          onImageError={onImageError}
        />
      ))}
    </span>
  );
}

function LegendGraphicView({
  graphic,
  size,
  rotation,
  onImageError,
}: {
  graphic: LegendGraphic;
  size: number;
  rotation: number;
  onImageError: () => void;
}) {
  if (graphic.kind === "image") {
    return (
      <img
        className="layer-legend-graphic"
        src={graphic.url}
        alt=""
        width={size}
        height={size}
        onError={onImageError}
      />
    );
  }
  return <MarkIcon graphic={graphic} size={size} rotation={rotation} />;
}

function MarkIcon({
  graphic,
  size,
  rotation,
}: {
  graphic: Extract<LegendGraphic, { kind: "mark" }>;
  size: number;
  rotation: number;
}) {
  return (
    <svg
      className="layer-legend-mark"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      aria-hidden="true"
      style={{ transform: rotation ? `rotate(${rotation}deg)` : undefined }}
    >
      <MarkShape
        mark={graphic.mark}
        fill={graphic.fill ?? "none"}
        fillOpacity={graphic.fillOpacity}
        stroke={graphic.stroke ?? (graphic.fill ? "none" : "#333333")}
        strokeWidth={graphic.strokeWidth}
        strokeOpacity={graphic.strokeOpacity}
      />
    </svg>
  );
}

function MarkShape({
  mark,
  fill,
  fillOpacity,
  stroke,
  strokeWidth,
  strokeOpacity,
}: {
  mark: LegendMarkName;
  fill: string;
  fillOpacity: number;
  stroke: string;
  strokeWidth: number;
  strokeOpacity: number;
}) {
  const paint = {
    fill,
    fillOpacity,
    stroke,
    strokeWidth,
    strokeOpacity,
  };
  if (mark === "circle") {
    return <circle cx="8" cy="8" r="5.5" {...paint} />;
  }
  if (mark === "triangle") {
    return <polygon points="8,2 14,14 2,14" {...paint} />;
  }
  if (mark === "star") {
    return <polygon points="8,1.5 9.8,6.2 14.8,6.2 10.8,9.1 12.3,14 8,11.1 3.7,14 5.2,9.1 1.2,6.2 6.2,6.2" {...paint} />;
  }
  if (mark === "cross") {
    return <path d="M7 2h2v5h5v2H9v5H7V9H2V7h5z" {...paint} />;
  }
  if (mark === "x") {
    return <path d="M3.2 2.2 8 7l4.8-4.8 1 1L9 8l4.8 4.8-1 1L8 9l-4.8 4.8-1-1L7 8 2.2 3.2z" {...paint} />;
  }
  if (mark === "hline") {
    return <path d="M2 8h12" fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeOpacity={strokeOpacity} />;
  }
  if (mark === "vline") {
    return <path d="M8 2v12" fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeOpacity={strokeOpacity} />;
  }
  if (mark === "slash") {
    return <path d="M3 13 13 3" fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeOpacity={strokeOpacity} />;
  }
  if (mark === "backslash") {
    return <path d="M3 3 13 13" fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeOpacity={strokeOpacity} />;
  }
  return <rect x="3" y="3" width="10" height="10" {...paint} />;
}

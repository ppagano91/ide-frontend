import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { IconButton } from "../../components/IconButton.tsx";
import { text } from "../../i18n/messages.ts";

export type ViewerLayer = {
  id: string;
  title: string;
};

export function LayerPanel({
  layers,
  open,
  onToggle,
}: {
  layers: readonly ViewerLayer[];
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <aside className={open ? "layer-panel" : "layer-panel is-collapsed"} aria-label={text("viewerLayers")}>
      <div className="layer-panel-bar">
        {open ? <h2>{text("viewerLayers")}</h2> : <h2 className="sr-only">{text("viewerLayers")}</h2>}
        <IconButton label={open ? text("closeLayerPanel") : text("openLayerPanel")} onClick={onToggle}>
          {open ? (
            <PanelLeftClose aria-hidden="true" size={18} />
          ) : (
            <PanelLeftOpen aria-hidden="true" size={18} />
          )}
        </IconButton>
      </div>
      {open ? (
        layers.length === 0 ? (
          <p className="layer-panel-empty">{text("viewerLayersEmpty")}</p>
        ) : (
          <ul className="layer-list">
            {layers.map((layer) => (
              <li key={layer.id}>{layer.title}</li>
            ))}
          </ul>
        )
      ) : null}
    </aside>
  );
}

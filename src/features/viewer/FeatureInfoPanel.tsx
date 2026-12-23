import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { IconButton } from "../../components/IconButton.tsx";
import { text } from "../../i18n/messages.ts";
import type { LayerQueryResult } from "./feature-info.ts";

export function FeatureInfoPanel({
  state,
  results,
  message,
  featureIndex,
  onFeatureIndex,
  onClose,
}: {
  state: "loading" | "ready" | "error";
  results: readonly LayerQueryResult[];
  message: string | null;
  featureIndex: ReadonlyMap<number, number>;
  onFeatureIndex: (publicationId: number, index: number) => void;
  onClose: () => void;
}) {
  const featureTotal = results.reduce((sum, layer) => sum + layer.features.length, 0);
  return (
    <aside className="feature-info-panel" aria-label={text("viewerMoreInfo")}>
      <div className="feature-info-bar">
        <h2>{text("viewerMoreInfo")}</h2>
        <IconButton label={text("closeFeatureInfo")} onClick={onClose}>
          <X aria-hidden="true" size={18} />
        </IconButton>
      </div>
      {state === "loading" ? (
        <p className="feature-info-status" role="status">
          {text("viewerFeatureInfoLoading")}
        </p>
      ) : null}
      {state === "error" ? (
        <p className="feature-info-status" role="alert">
          {message ?? text("viewerFeatureInfoError")}
        </p>
      ) : null}
      {state === "ready" && featureTotal === 0 && results.every((layer) => layer.error === null) ? (
        <p className="feature-info-status">{text("viewerFeatureInfoEmpty")}</p>
      ) : null}
      {state !== "loading"
        ? results.map((layer) => {
            const index = featureIndex.get(layer.publicationId) ?? 0;
            const feature = layer.features[index];
            return (
              <section key={layer.publicationId} className="feature-info-layer">
                <h3>
                  {layer.datasetTitle}{" "}
                  <span>
                    {layer.features.length} {text("viewerFeatureCount")}
                  </span>
                </h3>
                {layer.error ? <p className="feature-info-status">{layer.error}</p> : null}
                {layer.features.length > 1 ? (
                  <div className="feature-info-nav">
                    <IconButton
                      label={text("previousFeature")}
                      disabled={index <= 0}
                      onClick={() => onFeatureIndex(layer.publicationId, index - 1)}
                    >
                      <ChevronLeft aria-hidden="true" size={16} />
                    </IconButton>
                    <span>
                      {index + 1}/{layer.features.length}
                    </span>
                    <IconButton
                      label={text("nextFeature")}
                      disabled={index >= layer.features.length - 1}
                      onClick={() => onFeatureIndex(layer.publicationId, index + 1)}
                    >
                      <ChevronRight aria-hidden="true" size={16} />
                    </IconButton>
                  </div>
                ) : null}
                {feature ? (
                  <dl className="feature-info-attrs">
                    {feature.attributes.map((attribute) => (
                      <div key={attribute.name}>
                        <dt>{attribute.name}</dt>
                        <dd>{attribute.value === "" ? text("viewerNullValue") : displayValue(attribute.value)}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </section>
            );
          })
        : null}
    </aside>
  );
}

function displayValue(value: string): string {
  if (value === "true") {
    return text("viewerBooleanTrue");
  }
  if (value === "false") {
    return text("viewerBooleanFalse");
  }
  return value;
}

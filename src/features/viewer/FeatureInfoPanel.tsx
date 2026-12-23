import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { IconButton } from "../../components/IconButton.tsx";
import { text } from "../../i18n/messages.ts";
import { CoordinatesLine } from "./CoordinatesLine.tsx";
import {
  flattenQueryResults,
  type LayerQueryResult,
  type MapQuerySnapshot,
} from "./feature-info.ts";

export function FeatureInfoPanel({
  state,
  results,
  message,
  snapshot,
  featureIndex,
  onFeatureIndex,
  onCopy,
  onClose,
}: {
  state: "loading" | "ready" | "error";
  results: readonly LayerQueryResult[];
  message: string | null;
  snapshot: MapQuerySnapshot | null;
  featureIndex: number;
  onFeatureIndex: (index: number) => void;
  onCopy: () => void;
  onClose: () => void;
}) {
  const features = flattenQueryResults(results);
  const total = features.length;
  const index = Math.min(Math.max(featureIndex, 0), Math.max(total - 1, 0));
  const current = features[index];
  const errors = results.filter((layer) => layer.error !== null);

  return (
    <aside
      className="feature-info-panel"
      aria-label={text("viewerMoreInfo")}
      tabIndex={0}
      onKeyDown={(event) => {
        if (total < 2) {
          return;
        }
        if (event.key === "ArrowLeft" && index > 0) {
          event.preventDefault();
          onFeatureIndex(index - 1);
        }
        if (event.key === "ArrowRight" && index < total - 1) {
          event.preventDefault();
          onFeatureIndex(index + 1);
        }
      }}
    >
      <div className="feature-info-bar">
        <h2>{text("viewerMoreInfo")}</h2>
        <IconButton className="compact" label={text("closeFeatureInfo")} onClick={onClose}>
          <X aria-hidden="true" size={16} />
        </IconButton>
      </div>
      {snapshot ? <CoordinatesLine lat={snapshot.lat} lng={snapshot.lng} onCopy={onCopy} /> : null}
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
      {state === "ready" && total === 0 && errors.length === 0 ? (
        <p className="feature-info-status">{text("viewerFeatureInfoEmpty")}</p>
      ) : null}
      {state === "ready" && current ? (
        <>
          {total > 1 ? (
            <div className="feature-info-nav">
              <IconButton
                className="compact"
                label={text("previousFeature")}
                disabled={index <= 0}
                onClick={() => onFeatureIndex(index - 1)}
              >
                <ChevronLeft aria-hidden="true" size={16} />
              </IconButton>
              <span>
                {text("viewerEntity")} {index + 1} {text("viewerOf")} {total}
              </span>
              <IconButton
                className="compact"
                label={text("nextFeature")}
                disabled={index >= total - 1}
                onClick={() => onFeatureIndex(index + 1)}
              >
                <ChevronRight aria-hidden="true" size={16} />
              </IconButton>
            </div>
          ) : null}
          <p className="feature-info-dataset">{current.datasetTitle}</p>
          <dl className="feature-info-attrs">
            {current.feature.attributes.map((attribute) => (
              <div key={attribute.name}>
                <dt>{attribute.name}</dt>
                <dd>{attribute.value === "" ? text("viewerNullValue") : displayValue(attribute.value)}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : null}
      {state === "ready" && errors.length > 0 ? (
        <ul className="feature-info-errors">
          {errors.map((layer) => (
            <li key={layer.publicationId}>
              {layer.datasetTitle}: {layer.error}
            </li>
          ))}
        </ul>
      ) : null}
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

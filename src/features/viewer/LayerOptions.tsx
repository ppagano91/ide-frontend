import { ArrowDown, ArrowUp, Scan, X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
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
  onClose,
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
  onClose: () => void;
}) {
  const titleId = useId();
  const nameId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeAction = useRef(onClose);
  const percent = Math.round(opacity * 100);

  useEffect(() => {
    closeAction.current = onClose;
  });

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLElement>("button, input")?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeAction.current();
        return;
      }
      if (event.key !== "Tab" || !dialog) {
        return;
      }
      const focusable = [
        ...dialog.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)"),
      ];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
      requestAnimationFrame(() => {
        previous?.focus();
      });
    };
  }, []);

  return createPortal(
    <div
      className="modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="modal layer-options-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={nameId}
      >
        <div className="layer-options-header">
          <div>
            <h2 id={titleId}>{text("layerOptions")}</h2>
            <p id={nameId}>{layer.datasetTitle}</p>
          </div>
          <IconButton className="compact" label={text("closeLayerOptions")} onClick={onClose}>
            <X aria-hidden="true" size={18} />
          </IconButton>
        </div>
        <div className="layer-options">
          <label className="layer-opacity">
            <span>{text("layerOpacity")}</span>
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
            <span>{percent}%</span>
          </label>
          <div className="layer-options-actions">
            <IconButton
              className="compact"
              label={text("layerMoveUp")}
              disabled={!canMoveUp}
              onClick={onMoveUp}
            >
              <ArrowUp aria-hidden="true" size={16} />
            </IconButton>
            <IconButton
              className="compact"
              label={text("layerMoveDown")}
              disabled={!canMoveDown}
              onClick={onMoveDown}
            >
              <ArrowDown aria-hidden="true" size={16} />
            </IconButton>
            <IconButton className="compact" label={text("layerZoom")} onClick={onZoom}>
              <Scan aria-hidden="true" size={16} />
            </IconButton>
          </div>
          {extentMessage ? <p className="layer-item-note">{extentMessage}</p> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

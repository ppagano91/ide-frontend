import { ArrowDown, ArrowUp, EllipsisVertical, Scan } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { IconButton } from "../../components/IconButton.tsx";
import { text } from "../../i18n/messages.ts";

export function LayerActions({
  open,
  canMoveUp,
  canMoveDown,
  onToggle,
  onMoveUp,
  onMoveDown,
  onZoom,
}: {
  open: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggle: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onZoom: () => void;
}) {
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        onToggle();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onToggle();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onToggle, open]);

  return (
    <div className="layer-actions" ref={rootRef}>
      <IconButton
        className={open ? "compact is-selected" : "compact"}
        label={text("layerActions")}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={onToggle}
      >
        <EllipsisVertical aria-hidden="true" size={16} />
      </IconButton>
      {open ? (
        <div className="layer-actions-menu" id={menuId} role="menu" aria-label={text("layerActions")}>
          <IconButton className="compact" label={text("layerZoom")} onClick={onZoom}>
            <Scan aria-hidden="true" size={16} />
          </IconButton>
          <IconButton className="compact" label={text("layerMoveUp")} disabled={!canMoveUp} onClick={onMoveUp}>
            <ArrowUp aria-hidden="true" size={16} />
          </IconButton>
          <IconButton className="compact" label={text("layerMoveDown")} disabled={!canMoveDown} onClick={onMoveDown}>
            <ArrowDown aria-hidden="true" size={16} />
          </IconButton>
        </div>
      ) : null}
    </div>
  );
}

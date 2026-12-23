import { Copy, Info } from "lucide-react";
import { useEffect, useRef } from "react";
import { IconButton } from "../../components/IconButton.tsx";
import { text } from "../../i18n/messages.ts";
import { formatCoordinate, type MapQuerySnapshot } from "./feature-info.ts";

export function MapContextMenu({
  snapshot,
  canQuery,
  onCopy,
  onMoreInfo,
  onClose,
}: {
  snapshot: MapQuerySnapshot;
  canQuery: boolean;
  onCopy: () => void;
  onMoreInfo: () => void;
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = menuRef.current;
    if (!node) {
      return;
    }
    const parent = node.offsetParent instanceof HTMLElement ? node.offsetParent : node.parentElement;
    const width = parent?.clientWidth ?? window.innerWidth;
    const height = parent?.clientHeight ?? window.innerHeight;
    const left = Math.max(8, Math.min(snapshot.x + 8, width - node.offsetWidth - 8));
    const top = Math.max(8, Math.min(snapshot.y + 8, height - node.offsetHeight - 8));
    node.style.left = `${left}px`;
    node.style.top = `${top}px`;
  }, [snapshot.x, snapshot.y]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    function onPointer(event: PointerEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className="map-context-menu"
      role="menu"
      aria-label={text("viewerContextMenu")}
      style={{ left: snapshot.x + 8, top: snapshot.y + 8 }}
    >
      <div className="map-context-coords">
        <p>
          {text("viewerLatitude")}: {formatCoordinate(snapshot.lat)}
        </p>
        <p>
          {text("viewerLongitude")}: {formatCoordinate(snapshot.lng)}
        </p>
        <IconButton label={text("copyCoordinates")} onClick={onCopy}>
          <Copy aria-hidden="true" size={16} />
        </IconButton>
      </div>
      <button
        type="button"
        className="map-context-action"
        role="menuitem"
        disabled={!canQuery}
        onClick={onMoreInfo}
      >
        <Info aria-hidden="true" size={16} />
        <span>{text("viewerMoreInfo")}</span>
      </button>
    </div>
  );
}

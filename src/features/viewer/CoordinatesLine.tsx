import { Copy, MapPin } from "lucide-react";
import { IconButton } from "../../components/IconButton.tsx";
import { useTooltip } from "../../components/use-tooltip.tsx";
import { text } from "../../i18n/messages.ts";
import { formatCoordinateDisplay } from "./feature-info.ts";

export function CoordinatesLine({
  lat,
  lng,
  onCopy,
}: {
  lat: number;
  lng: number;
  onCopy: () => void;
}) {
  const order = text("coordinatesOrder");
  const tip = useTooltip<HTMLSpanElement>(order);
  const shown = `${formatCoordinateDisplay(lat)}, ${formatCoordinateDisplay(lng)}`;
  return (
    <div className="map-context-coords">
      <MapPin aria-hidden="true" size={14} />
      <span
        ref={tip.ref}
        className="map-context-coords-value"
        tabIndex={0}
        aria-label={`${shown}. ${order}`}
        onPointerDown={tip.onPointerDown}
        onMouseEnter={tip.onMouseEnter}
        onMouseLeave={tip.onMouseLeave}
        onFocus={tip.onFocus}
        onBlur={tip.onBlur}
      >
        {shown}
      </span>
      {tip.tooltip}
      <IconButton className="compact" label={text("copyCoordinates")} onClick={onCopy}>
        <Copy aria-hidden="true" size={14} />
      </IconButton>
    </div>
  );
}

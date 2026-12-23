import { MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { useTooltip } from "../../components/use-tooltip.tsx";
import { text } from "../../i18n/messages.ts";
import { formatCoordinateCopy, formatCoordinateDisplay } from "./feature-info.ts";

export function CoordinatesLine({ lat, lng }: { lat: number; lng: number }) {
  const tip = useTooltip<HTMLButtonElement>(text("copyCoordinates"));
  const shown = `${formatCoordinateDisplay(lat)}, ${formatCoordinateDisplay(lng)}`;
  const [feedback, setFeedback] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (feedback === "idle") {
      return;
    }
    const timer = window.setTimeout(() => setFeedback("idle"), 1600);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(formatCoordinateCopy(lat, lng));
      setFeedback("copied");
    } catch {
      setFeedback("failed");
    }
  }

  const label =
    feedback === "copied"
      ? text("coordinatesCopied")
      : feedback === "failed"
        ? text("coordinatesCopyFailed")
        : shown;

  return (
    <>
      <button
        ref={tip.ref}
        type="button"
        className="map-context-coords"
        aria-label={`${text("copyCoordinates")}. ${shown}. ${text("coordinatesOrder")}`}
        onClick={() => {
          void copy();
        }}
        onPointerDown={tip.onPointerDown}
        onMouseEnter={tip.onMouseEnter}
        onMouseLeave={tip.onMouseLeave}
        onFocus={tip.onFocus}
        onBlur={tip.onBlur}
      >
        <MapPin aria-hidden="true" size={14} />
        <span className="map-context-coords-value" aria-live="polite">
          {label}
        </span>
      </button>
      {tip.tooltip}
    </>
  );
}

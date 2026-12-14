import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { placeTooltip } from "./tooltip-placement.ts";

export function TooltipBubble({ anchor, label }: { anchor: HTMLElement; label: string }) {
  const bubbleRef = useRef<HTMLSpanElement>(null);
  const [style, setStyle] = useState<{
    top: number;
    left: number;
    visibility: "hidden" | "visible";
  }>({ top: 0, left: 0, visibility: "hidden" });

  useLayoutEffect(() => {
    const bubble = bubbleRef.current;
    if (!bubble) {
      return;
    }
    const place = () => {
      const anchorRect = anchor.getBoundingClientRect();
      const bubbleRect = bubble.getBoundingClientRect();
      const next = placeTooltip(
        {
          top: anchorRect.top,
          left: anchorRect.left,
          width: anchorRect.width,
          height: anchorRect.height,
        },
        {
          top: bubbleRect.top,
          left: bubbleRect.left,
          width: bubbleRect.width,
          height: bubbleRect.height,
        },
        { width: window.innerWidth, height: window.innerHeight },
      );
      setStyle({ top: next.top, left: next.left, visibility: "visible" });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor, label]);

  return createPortal(
    <span
      ref={bubbleRef}
      className="tooltip"
      role="tooltip"
      aria-hidden="true"
      style={{
        top: style.top,
        left: style.left,
        visibility: style.visibility,
        pointerEvents: "none",
      }}
    >
      {label}
    </span>,
    document.body,
  );
}

import { useRef, useState, type FocusEvent, type ReactNode, type RefObject } from "react";
import { TooltipBubble } from "./Tooltip.tsx";

type TooltipHandlers = {
  onPointerDown: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
  onBlur: () => void;
};

export function useTooltip<T extends HTMLElement>(label: string): {
  ref: RefObject<T | null>;
  tooltip: ReactNode;
} & TooltipHandlers {
  const ref = useRef<T>(null);
  const fromPointer = useRef(false);
  const [anchor, setAnchor] = useState<T | null>(null);
  const [hovered, setHovered] = useState(false);
  const [keyFocus, setKeyFocus] = useState(false);
  const open = (hovered || keyFocus) && anchor !== null;

  const remember = () => {
    setAnchor(ref.current);
  };

  return {
    ref,
    onPointerDown: () => {
      fromPointer.current = true;
    },
    onMouseEnter: () => {
      remember();
      setHovered(true);
    },
    onMouseLeave: () => setHovered(false),
    onFocus: (event) => {
      if (!fromPointer.current && event.currentTarget.matches(":focus-visible")) {
        remember();
        setKeyFocus(true);
      }
    },
    onBlur: () => {
      fromPointer.current = false;
      setKeyFocus(false);
    },
    tooltip: open && anchor ? <TooltipBubble anchor={anchor} label={label} /> : null,
  };
}

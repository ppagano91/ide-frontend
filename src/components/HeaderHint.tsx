import { useTooltip } from "./use-tooltip.tsx";

export function HeaderHint({ label, description }: { label: string; description: string }) {
  const tip = useTooltip<HTMLSpanElement>(description);
  return (
    <span
      ref={tip.ref}
      className="header-hint"
      tabIndex={0}
      onPointerDown={tip.onPointerDown}
      onMouseEnter={() => tip.onMouseEnter()}
      onMouseLeave={() => tip.onMouseLeave()}
      onFocus={(event) => tip.onFocus(event)}
      onBlur={() => tip.onBlur()}
    >
      {label}
      {tip.tooltip}
    </span>
  );
}

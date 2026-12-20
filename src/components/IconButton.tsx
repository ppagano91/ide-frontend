import type { ButtonHTMLAttributes, FocusEvent, MouseEvent, PointerEvent, ReactNode } from "react";
import { Link } from "react-router";
import { useTooltip } from "./use-tooltip.tsx";

function classes(className?: string): string {
  return className ? `icon-button ${className}` : "icon-button";
}

export function IconButton({
  label,
  children,
  className,
  type = "button",
  onPointerDown,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  const tip = useTooltip<HTMLButtonElement>(label);
  return (
    <>
      <button
        {...props}
        ref={tip.ref}
        type={type}
        className={classes(className)}
        aria-label={label}
        onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
          tip.onPointerDown();
          onPointerDown?.(event);
        }}
        onMouseEnter={(event: MouseEvent<HTMLButtonElement>) => {
          tip.onMouseEnter();
          onMouseEnter?.(event);
        }}
        onMouseLeave={(event: MouseEvent<HTMLButtonElement>) => {
          tip.onMouseLeave();
          onMouseLeave?.(event);
        }}
        onFocus={(event: FocusEvent<HTMLButtonElement>) => {
          tip.onFocus(event);
          onFocus?.(event);
        }}
        onBlur={(event: FocusEvent<HTMLButtonElement>) => {
          tip.onBlur();
          onBlur?.(event);
        }}
      >
        {children}
      </button>
      {tip.tooltip}
    </>
  );
}

export function IconAnchor({
  label,
  href,
  children,
  className,
}: {
  label: string;
  href: string;
  children: ReactNode;
  className?: string;
}) {
  const tip = useTooltip<HTMLAnchorElement>(label);
  return (
    <>
      <a
        ref={tip.ref}
        href={href}
        target="_blank"
        rel="noreferrer"
        className={classes(className)}
        aria-label={label}
        onPointerDown={tip.onPointerDown}
        onMouseEnter={tip.onMouseEnter}
        onMouseLeave={tip.onMouseLeave}
        onFocus={tip.onFocus}
        onBlur={tip.onBlur}
      >
        {children}
      </a>
      {tip.tooltip}
    </>
  );
}

export function IconLink({
  label,
  to,
  children,
  className,
}: {
  label: string;
  to: string;
  children: ReactNode;
  className?: string;
}) {
  const tip = useTooltip<HTMLAnchorElement>(label);
  return (
    <>
      <Link
        ref={tip.ref}
        to={to}
        className={classes(className)}
        aria-label={label}
        onPointerDown={tip.onPointerDown}
        onMouseEnter={tip.onMouseEnter}
        onMouseLeave={tip.onMouseLeave}
        onFocus={tip.onFocus}
        onBlur={tip.onBlur}
      >
        {children}
      </Link>
      {tip.tooltip}
    </>
  );
}

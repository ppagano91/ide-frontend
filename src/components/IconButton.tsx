import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router";

function classes(className?: string): string {
  return className ? `icon-button ${className}` : "icon-button";
}

export function IconButton({
  label,
  children,
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return (
    <button {...props} type={type} className={classes(className)} aria-label={label}>
      {children}
      <span className="tooltip" role="tooltip" aria-hidden="true">
        {label}
      </span>
    </button>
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
  return (
    <Link to={to} className={classes(className)} aria-label={label}>
      {children}
      <span className="tooltip" role="tooltip" aria-hidden="true">
        {label}
      </span>
    </Link>
  );
}

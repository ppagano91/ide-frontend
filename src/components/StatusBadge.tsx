import type { ReactNode } from "react";

export function StatusBadge({
  tone,
  children,
}: {
  tone: "ok" | "muted" | "danger";
  children: ReactNode;
}) {
  const toneClass = tone === "ok" ? "badge ok" : tone === "danger" ? "badge danger" : "badge";
  return <span className={toneClass}>{children}</span>;
}

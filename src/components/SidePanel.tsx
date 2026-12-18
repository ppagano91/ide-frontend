import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { text } from "../i18n/messages.ts";
import { IconButton } from "./IconButton.tsx";

export function SidePanel({
  labelledBy,
  onClose,
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const closeAction = useRef(onClose);

  useEffect(() => {
    closeAction.current = onClose;
  });

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || document.querySelector("[role='alertdialog']")) {
        return;
      }
      event.preventDefault();
      closeAction.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, []);

  return createPortal(
    <aside
      ref={panelRef}
      className="side-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      tabIndex={-1}
    >
      <IconButton className="panel-close" label={text("closePanel")} onClick={onClose}>
        <X aria-hidden="true" size={18} />
      </IconButton>
      {children}
    </aside>,
    document.body,
  );
}

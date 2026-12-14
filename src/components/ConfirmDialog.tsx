import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { text } from "../i18n/messages.ts";

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  pending,
  danger = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  pending: boolean;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelAction = useRef(onCancel);
  const pendingNow = useRef(pending);

  useEffect(() => {
    cancelAction.current = onCancel;
    pendingNow.current = pending;
  });

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLElement>("[data-confirm-cancel]")?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (!pendingNow.current) {
          event.preventDefault();
          cancelAction.current();
        }
        return;
      }
      if (event.key !== "Tab" || !dialog) {
        return;
      }
      const focusable = [...dialog.querySelectorAll<HTMLElement>("button:not(:disabled), [href], input:not(:disabled)")];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, []);

  return createPortal(
    <div className="modal-backdrop">
      <div
        ref={dialogRef}
        className="modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-description"
      >
        <h2 id="confirm-title">{title}</h2>
        <p id="confirm-description">{description}</p>
        <div className="actions">
          <button type="button" className="button secondary" data-confirm-cancel onClick={onCancel} disabled={pending}>
            {text("cancel")}
          </button>
          <button
            type="button"
            className={danger ? "button danger" : "button"}
            onClick={() => {
              if (!pending) {
                onConfirm();
              }
            }}
            disabled={pending}
          >
            {pending ? text("working") : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

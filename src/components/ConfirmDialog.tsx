import type { ReactNode } from "react";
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
  return (
    <div className="confirm" role="alertdialog" aria-label={title}>
      <h3>{title}</h3>
      <p>{description}</p>
      <div className="actions">
        <button
          type="button"
          className={danger ? "button danger" : "button"}
          onClick={onConfirm}
          disabled={pending}
        >
          {pending ? text("working") : confirmLabel}
        </button>
        <button type="button" className="button secondary" onClick={onCancel} disabled={pending}>
          {text("cancel")}
        </button>
      </div>
    </div>
  );
}

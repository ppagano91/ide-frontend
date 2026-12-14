import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { text } from "../i18n/messages.ts";
import { SUCCESS_TOAST_MS, ToastContext, type ToastApi } from "./toast-context.ts";

type ToastTone = "success" | "error";

type ToastItem = {
  id: number;
  tone: ToastTone;
  message: string;
  generation: number;
};

export function ToastProvider({
  children,
  successMs = SUCCESS_TOAST_MS,
}: {
  children: ReactNode;
  successMs?: number;
}) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const push = useCallback((tone: ToastTone, message: string) => {
    nextId.current += 1;
    const id = nextId.current;
    setItems((current) => {
      const existing = current.find((item) => item.tone === tone && item.message === message);
      if (existing) {
        return current.map((item) =>
          item.id === existing.id ? { ...item, generation: item.generation + 1 } : item,
        );
      }
      return [...current, { id, tone, message, generation: 0 }];
    });
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => push("success", message),
      error: (message) => push("error", message),
    }),
    [push],
  );

  useEffect(() => {
    const timers = items
      .filter((item) => item.tone === "success")
      .map((item) => window.setTimeout(() => dismiss(item.id), successMs));
    return () => {
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
    };
  }, [dismiss, items, successMs]);

  return (
    <ToastContext value={api}>
      {children}
      {items.length > 0 ? (
        <ToastViewport items={items} onDismiss={dismiss} />
      ) : null}
    </ToastContext>
  );
}

function ToastViewport({
  items,
  onDismiss,
}: {
  items: readonly ToastItem[];
  onDismiss: (id: number) => void;
}) {
  return createPortal(
    <div className="toast-viewport">
      {items.map((item) => (
        <article
          key={item.id}
          className={item.tone === "error" ? "toast toast-error" : "toast toast-success"}
          role={item.tone === "error" ? "alert" : "status"}
        >
          <p>{item.message}</p>
          <button type="button" className="toast-close" aria-label={text("closeNotice")} onClick={() => onDismiss(item.id)}>
            <X aria-hidden="true" size={16} />
          </button>
        </article>
      ))}
    </div>,
    document.body,
  );
}

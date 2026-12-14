import { createContext, useContext } from "react";

export const SUCCESS_TOAST_MS = 5000;

export type ToastApi = {
  success: (message: string) => void;
  error: (message: string) => void;
};

export const ToastContext = createContext<ToastApi | null>(null);

export function useToasts(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) {
    throw new Error("useToasts must be used within ToastProvider");
  }
  return api;
}

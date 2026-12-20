import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { StatusView } from "../../components/StatusView.tsx";
import { useAuth } from "./auth-state.ts";

export function RequireAuth({ children }: { children: ReactNode }) {
  const auth = useAuth();
  if (auth.status === "loading") {
    return <StatusView />;
  }
  if (auth.status === "error") {
    return <StatusView error={auth.error} onRetry={() => void auth.refresh()} />;
  }
  if (auth.status !== "authenticated" || !auth.user) {
    return <Navigate to="/" replace />;
  }
  return children;
}

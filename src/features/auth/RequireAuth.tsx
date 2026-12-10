import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { StatusView } from "../../components/StatusView.tsx";
import { useAuth } from "./auth-state.ts";
import { loginRouteFor } from "./paths.ts";

export function RequireAuth({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.status === "loading") {
    return <StatusView />;
  }
  if (auth.status === "error") {
    return <StatusView error={auth.error} onRetry={() => void auth.refresh()} />;
  }
  if (auth.status !== "authenticated" || !auth.user) {
    return <Navigate to={loginRouteFor(location.search)} replace />;
  }
  return children;
}

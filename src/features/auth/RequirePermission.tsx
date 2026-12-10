import type { ReactNode } from "react";
import { ForbiddenPage } from "../../pages/ForbiddenPage.tsx";
import { useAuth } from "./auth-state.ts";
import { hasAnyPermission } from "./permissions.ts";

export function RequirePermission({
  anyOf,
  children,
}: {
  anyOf: readonly string[];
  children: ReactNode;
}) {
  const { permissions } = useAuth();
  if (!hasAnyPermission(permissions, anyOf)) {
    return <ForbiddenPage />;
  }
  return children;
}

import { Outlet } from "react-router";
import { PERMISSIONS } from "../auth/permissions.ts";
import { RequirePermission } from "../auth/RequirePermission.tsx";

export function ConnectionsLayout() {
  return (
    <RequirePermission anyOf={[PERMISSIONS.dataSourcesManage]}>
      <Outlet />
    </RequirePermission>
  );
}

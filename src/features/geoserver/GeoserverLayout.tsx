import { Outlet } from "react-router";
import { PERMISSIONS } from "../auth/permissions.ts";
import { RequirePermission } from "../auth/RequirePermission.tsx";

export function GeoserverLayout() {
  return (
    <RequirePermission anyOf={[PERMISSIONS.geoserverManage]}>
      <Outlet />
    </RequirePermission>
  );
}

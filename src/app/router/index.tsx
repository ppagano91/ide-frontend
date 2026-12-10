import { createBrowserRouter, type RouteObject } from "react-router";
import { AppLayout } from "../../components/layout/AppLayout.tsx";
import { ConnectionsPage } from "../../features/connections/ConnectionsPage.tsx";
import { HomePage } from "../../features/home/HomePage.tsx";
import { LoginPage } from "../../features/auth/LoginPage.tsx";
import { PERMISSIONS } from "../../features/auth/permissions.ts";
import { RequireAuth } from "../../features/auth/RequireAuth.tsx";
import { RequirePermission } from "../../features/auth/RequirePermission.tsx";
import { loginRoute } from "../../features/auth/paths.ts";
import { RecordsPage } from "../../features/records/RecordsPage.tsx";
import { ResourcesPage } from "../../features/resources/ResourcesPage.tsx";
import { NotFoundPage } from "../../pages/NotFoundPage.tsx";

export const appRoutes: RouteObject[] = [
  { path: loginRoute, element: <LoginPage /> },
  {
    path: "/",
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <HomePage /> },
      {
        path: "conexiones",
        element: (
          <RequirePermission anyOf={[PERMISSIONS.dataSourcesManage]}>
            <ConnectionsPage />
          </RequirePermission>
        ),
      },
      {
        path: "recursos",
        element: (
          <RequirePermission
            anyOf={[PERMISSIONS.dataResourcesDiscover, PERMISSIONS.dataResourcesManage]}
          >
            <ResourcesPage />
          </RequirePermission>
        ),
      },
      {
        path: "registros",
        element: (
          <RequirePermission anyOf={[PERMISSIONS.dataResourcesDiscover]}>
            <RecordsPage />
          </RequirePermission>
        ),
      },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
];

export const router = createBrowserRouter(appRoutes);

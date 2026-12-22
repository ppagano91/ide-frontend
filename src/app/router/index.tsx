import { createBrowserRouter, type RouteObject } from "react-router";
import { AdminLayout } from "../../components/layout/AppLayout.tsx";
import { PublicLayout } from "../../components/layout/PublicLayout.tsx";
import { ConnectionCreatePage } from "../../features/connections/ConnectionCreatePage.tsx";
import { ConnectionDetailPage } from "../../features/connections/ConnectionDetailPage.tsx";
import { ConnectionsLayout } from "../../features/connections/ConnectionsLayout.tsx";
import { ConnectionsPage } from "../../features/connections/ConnectionsPage.tsx";
import { HomePage } from "../../features/home/HomePage.tsx";
import { LoginPage } from "../../features/auth/LoginPage.tsx";
import { PERMISSIONS } from "../../features/auth/permissions.ts";
import { RequireAuth } from "../../features/auth/RequireAuth.tsx";
import { RequirePermission } from "../../features/auth/RequirePermission.tsx";
import { loginRoute } from "../../features/auth/paths.ts";
import { PublicHomePage } from "../../features/portal/PublicHomePage.tsx";
import { ProfileDetailPage } from "../../features/access/ProfileDetailPage.tsx";
import { ProfilesPage } from "../../features/access/ProfilesPage.tsx";
import { UserDetailPage } from "../../features/access/UserDetailPage.tsx";
import { UsersPage } from "../../features/access/UsersPage.tsx";
import { DatasetCreatePage } from "../../features/datasets/DatasetCreatePage.tsx";
import { DatasetDetailPage } from "../../features/datasets/DatasetDetailPage.tsx";
import { DatasetsPage } from "../../features/datasets/DatasetsPage.tsx";
import { GeoserverCreatePage } from "../../features/geoserver/GeoserverCreatePage.tsx";
import { GeoserverDetailPage } from "../../features/geoserver/GeoserverDetailPage.tsx";
import { GeoserverLayout } from "../../features/geoserver/GeoserverLayout.tsx";
import { GeoserverPage } from "../../features/geoserver/GeoserverPage.tsx";
import { PublicationsPage } from "../../features/publications/PublicationsPage.tsx";
import { RecordsPage } from "../../features/records/RecordsPage.tsx";
import { ResourcesPage } from "../../features/resources/ResourcesPage.tsx";
import { ViewerRoute } from "../../features/viewer/ViewerRoute.tsx";
import { NotFoundPage } from "../../pages/NotFoundPage.tsx";

export const appRoutes: RouteObject[] = [
  { path: loginRoute, element: <LoginPage /> },
  {
    element: <PublicLayout />,
    children: [
      { path: "/", element: <PublicHomePage /> },
      {
        path: "/visor",
        element: <ViewerRoute />,
      },
    ],
  },
  {
    path: "/admin",
    element: (
      <RequireAuth>
        <AdminLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <HomePage /> },
      {
        path: "conexiones",
        element: <ConnectionsLayout />,
        children: [
          { index: true, element: <ConnectionsPage /> },
          { path: "nueva", element: <ConnectionCreatePage /> },
          { path: ":sourceId", element: <ConnectionDetailPage /> },
        ],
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
        path: "datasets",
        element: (
          <RequirePermission anyOf={[PERMISSIONS.datasetsManage]}>
            <DatasetsPage />
          </RequirePermission>
        ),
      },
      {
        path: "datasets/nuevo",
        element: (
          <RequirePermission anyOf={[PERMISSIONS.datasetsManage]}>
            <DatasetCreatePage />
          </RequirePermission>
        ),
      },
      {
        path: "datasets/:datasetId",
        element: (
          <RequirePermission anyOf={[PERMISSIONS.datasetsManage]}>
            <DatasetDetailPage />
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
      {
        path: "usuarios",
        element: (
          <RequirePermission anyOf={[PERMISSIONS.usersManage]}>
            <UsersPage />
          </RequirePermission>
        ),
      },
      {
        path: "usuarios/:userId",
        element: (
          <RequirePermission anyOf={[PERMISSIONS.usersManage]}>
            <UserDetailPage />
          </RequirePermission>
        ),
      },
      {
        path: "perfiles",
        element: (
          <RequirePermission anyOf={[PERMISSIONS.profilesManage]}>
            <ProfilesPage />
          </RequirePermission>
        ),
      },
      {
        path: "perfiles/nuevo",
        element: (
          <RequirePermission anyOf={[PERMISSIONS.profilesManage]}>
            <ProfileDetailPage />
          </RequirePermission>
        ),
      },
      {
        path: "perfiles/:profileId",
        element: (
          <RequirePermission anyOf={[PERMISSIONS.profilesManage]}>
            <ProfileDetailPage />
          </RequirePermission>
        ),
      },
      {
        path: "publicaciones",
        element: (
          <RequirePermission anyOf={[PERMISSIONS.publicationsManage]}>
            <PublicationsPage />
          </RequirePermission>
        ),
      },
      {
        path: "geoserver",
        element: <GeoserverLayout />,
        children: [
          { index: true, element: <GeoserverPage /> },
          { path: "nueva", element: <GeoserverCreatePage /> },
          { path: ":instanceId", element: <GeoserverDetailPage /> },
        ],
      },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
];

export const router = createBrowserRouter(appRoutes);

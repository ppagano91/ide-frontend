import { text, type MessageKey } from "../../i18n/messages.ts";

export const PERMISSIONS = {
  dataSourcesManage: "data_sources:manage",
  dataResourcesDiscover: "data_resources:discover",
  dataResourcesManage: "data_resources:manage",
  datasetsManage: "datasets:manage",
  usersManage: "users:manage",
  profilesManage: "profiles:manage",
  geoserverManage: "geoserver:manage",
  publicationsManage: "publications:manage",
} as const;

const labels: Record<string, MessageKey> = {
  [PERMISSIONS.dataSourcesManage]: "permissionSources",
  [PERMISSIONS.dataResourcesDiscover]: "permissionDiscover",
  [PERMISSIONS.dataResourcesManage]: "permissionResources",
  [PERMISSIONS.datasetsManage]: "permissionDatasets",
  [PERMISSIONS.usersManage]: "permissionUsers",
  [PERMISSIONS.profilesManage]: "permissionProfiles",
  [PERMISSIONS.geoserverManage]: "permissionGeoserver",
  [PERMISSIONS.publicationsManage]: "permissionPublications",
};

export const WORKSPACE_PERMISSIONS = [
  PERMISSIONS.dataSourcesManage,
  PERMISSIONS.dataResourcesDiscover,
  PERMISSIONS.dataResourcesManage,
  PERMISSIONS.datasetsManage,
  PERMISSIONS.usersManage,
  PERMISSIONS.profilesManage,
  PERMISSIONS.geoserverManage,
  PERMISSIONS.publicationsManage,
] as const;

export function hasAnyPermission(
  granted: readonly string[],
  required: readonly string[],
): boolean {
  return required.some((permission) => granted.includes(permission));
}

export function canOpenWorkspace(granted: readonly string[]): boolean {
  return hasAnyPermission(granted, WORKSPACE_PERMISSIONS);
}

export function permissionLabel(permission: string): string {
  const key = labels[permission];
  return key ? text(key) : permission;
}

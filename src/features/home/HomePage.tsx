import {
  Database,
  Globe,
  KeyRound,
  Layers,
  Search,
  Shield,
  Table,
  Upload,
  Users,
} from "lucide-react";
import { StatusBadge } from "../../components/StatusBadge.tsx";
import { formatTimestamp } from "../../i18n/format.ts";
import { text } from "../../i18n/messages.ts";
import { accountLabel } from "../auth/account-label.ts";
import { useAuth } from "../auth/auth-state.ts";
import { PERMISSIONS, permissionLabel } from "../auth/permissions.ts";

const permissionIcons = {
  [PERMISSIONS.dataSourcesManage]: Database,
  [PERMISSIONS.dataResourcesDiscover]: Search,
  [PERMISSIONS.dataResourcesManage]: Table,
  [PERMISSIONS.datasetsManage]: Layers,
  [PERMISSIONS.usersManage]: Users,
  [PERMISSIONS.profilesManage]: Shield,
  [PERMISSIONS.geoserverManage]: Globe,
  [PERMISSIONS.publicationsManage]: Upload,
} as const;

export function HomePage() {
  const { user } = useAuth();
  if (!user) {
    return null;
  }
  const count = user.permissions.length;
  return (
    <section className="panel account-summary">
      <header className="summary-head">
        <h1>{accountLabel(user)}</h1>
        <StatusBadge tone={user.isActive ? "ok" : "muted"}>
          {user.isActive ? text("userActive") : text("userInactive")}
        </StatusBadge>
      </header>
      <section className="permission-panel" aria-labelledby="permissions-heading">
        <div className="permission-panel-head">
          <h2 id="permissions-heading">{text("permissions")}</h2>
          {count > 0 ? (
            <span className="permission-count" aria-label={`${count} ${text("permissions")}`}>
              {count}
            </span>
          ) : null}
        </div>
        {count === 0 ? (
          <p className="hint">{text("noPermissions")}</p>
        ) : (
          <ul className="permission-grid">
            {user.permissions.map((permission) => {
              const Icon = permissionIcons[permission as keyof typeof permissionIcons] ?? KeyRound;
              return (
                <li key={permission}>
                  <Icon aria-hidden="true" />
                  <span>{permissionLabel(permission)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <details className="technical-details">
        <summary>{text("technicalDetails")}</summary>
        <table className="tech-table">
          <tbody>
            <tr>
              <th scope="row">{text("subject")}</th>
              <td>{user.subject}</td>
            </tr>
            <tr>
              <th scope="row">{text("issuer")}</th>
              <td>{user.issuer}</td>
            </tr>
            {user.expiresAt ? (
              <tr>
                <th scope="row">{text("expires")}</th>
                <td>
                  <time dateTime={user.expiresAt}>{formatTimestamp(user.expiresAt)}</time>
                </td>
              </tr>
            ) : null}
            {count > 0 ? (
              <tr>
                <th scope="row">{text("permissionCodes")}</th>
                <td>
                  {user.permissions.map((permission) => (
                    <code key={permission}>{permission}</code>
                  ))}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </details>
    </section>
  );
}

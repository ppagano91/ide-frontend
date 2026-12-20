import { StatusBadge } from "../../components/StatusBadge.tsx";
import { formatTimestamp } from "../../i18n/format.ts";
import { text } from "../../i18n/messages.ts";
import { accountLabel } from "../auth/account-label.ts";
import { useAuth } from "../auth/auth-state.ts";
import { permissionLabel } from "../auth/permissions.ts";

export function HomePage() {
  const { user } = useAuth();
  if (!user) {
    return null;
  }
  return (
    <section className="panel">
      <h1>{text("adminTitle")}</h1>
      <dl className="facts">
        <dt>{text("displayName")}</dt>
        <dd>{accountLabel(user)}</dd>
        <dt>{text("datasetStatus")}</dt>
        <dd>
          <StatusBadge tone={user.isActive ? "ok" : "muted"}>
            {user.isActive ? text("userActive") : text("userInactive")}
          </StatusBadge>
        </dd>
        <dt>{text("permissions")}</dt>
        <dd>
          {user.permissions.length === 0 ? (
            text("noPermissions")
          ) : (
            <ul className="permission-list">
              {user.permissions.map((permission) => (
                <li key={permission}>{permissionLabel(permission)}</li>
              ))}
            </ul>
          )}
        </dd>
      </dl>
      <details className="technical-details">
        <summary>{text("technicalDetails")}</summary>
        <dl className="facts">
          <dt>{text("subject")}</dt>
          <dd>{user.subject}</dd>
          <dt>{text("issuer")}</dt>
          <dd>{user.issuer}</dd>
          {user.expiresAt ? (
            <>
              <dt>{text("expires")}</dt>
              <dd>
                <time dateTime={user.expiresAt}>{formatTimestamp(user.expiresAt)}</time>
              </dd>
            </>
          ) : null}
          {user.permissions.length > 0 ? (
            <>
              <dt>{text("permissions")}</dt>
              <dd>
                <ul className="permission-list">
                  {user.permissions.map((permission) => (
                    <li key={permission}>
                      <code>{permission}</code>
                    </li>
                  ))}
                </ul>
              </dd>
            </>
          ) : null}
        </dl>
      </details>
    </section>
  );
}

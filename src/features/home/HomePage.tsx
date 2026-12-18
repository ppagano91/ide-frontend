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
      <div>
        <h1>{text("adminTitle")}</h1>
        <p>{text("homeIntro")}</p>
      </div>
      <section>
        <h2>{text("sessionTitle")}</h2>
        <dl className="facts">
          <dt>{text("displayName")}</dt>
          <dd>{accountLabel(user)}</dd>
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
          <dt>{text("datasetStatus")}</dt>
          <dd>{user.isActive ? text("userActive") : text("userInactive")}</dd>
          <dt>{text("permissions")}</dt>
          <dd>
            {user.permissions.length === 0 ? (
              text("noPermissions")
            ) : (
              <ul className="permission-list">
                {user.permissions.map((permission) => (
                  <li key={permission}>
                    <span>{permissionLabel(permission)}</span> <code>{permission}</code>
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </dl>
      </section>
    </section>
  );
}

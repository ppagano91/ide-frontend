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
      <div className="summary-head">
        <h1>{accountLabel(user)}</h1>
        <StatusBadge tone={user.isActive ? "ok" : "muted"}>
          {user.isActive ? text("userActive") : text("userInactive")}
        </StatusBadge>
      </div>
      {user.permissions.length === 0 ? (
        <p className="hint">{text("noPermissions")}</p>
      ) : (
        <ul className="permission-grid">
          {user.permissions.map((permission) => (
            <li key={permission}>{permissionLabel(permission)}</li>
          ))}
        </ul>
      )}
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
            {user.permissions.map((permission) => (
              <tr key={permission}>
                <th scope="row">{text("permissions")}</th>
                <td>
                  <code>{permission}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

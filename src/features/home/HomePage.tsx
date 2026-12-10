import { text } from "../../i18n/messages.ts";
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
        <h1>{text("homeTitle")}</h1>
        <p>{text("homeIntro")}</p>
      </div>
      <section>
        <h2>{text("sessionTitle")}</h2>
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

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("es", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

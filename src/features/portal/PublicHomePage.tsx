import { Link } from "react-router";
import { text } from "../../i18n/messages.ts";
import { useAuth } from "../auth/auth-state.ts";
import { hasAnyPermission, PERMISSIONS } from "../auth/permissions.ts";

const adminPermissions = [
  PERMISSIONS.dataSourcesManage,
  PERMISSIONS.dataResourcesDiscover,
  PERMISSIONS.dataResourcesManage,
];

export function PublicHomePage() {
  const { user, permissions } = useAuth();
  const canEnterAdmin = user !== null && hasAnyPermission(permissions, adminPermissions);
  return (
    <section className="panel">
      <h1>{text("publicTitle")}</h1>
      <p>{text("publicIntro")}</p>
      <p>{text("publicScope")}</p>
      {canEnterAdmin ? (
        <p className="actions">
          <Link to="/admin" className="button">
            {text("openAdmin")}
          </Link>
        </p>
      ) : null}
    </section>
  );
}

import { Eye, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { IconLink } from "../../components/IconButton.tsx";
import { StatusBadge } from "../../components/StatusBadge.tsx";
import { text } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeProfileError } from "../auth/error-text.ts";
import { hasAnyPermission, PERMISSIONS } from "../auth/permissions.ts";
import { useAuth } from "../auth/auth-state.ts";
import { parseProfiles, type AccessProfile } from "./api.ts";

export function ProfilesPage() {
  const { callApi, permissions } = useAuth();
  const canEdit = hasAnyPermission(permissions, [PERMISSIONS.profilesManage]);
  const [profiles, setProfiles] = useState<AccessProfile[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const payload = await callApi({ path: "/api/v1/profiles", signal });
        if (signal.aborted) {
          return;
        }
        setProfiles(parseProfiles(payload));
        setError(null);
      } catch (caught) {
        if (signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind === "unauthorized") {
          return;
        }
        setError(apiError);
      }
    },
    [callApi],
  );

  useEffect(() => {
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <section className="panel">
      <div className="toolbar">
        <h1>{text("profilesTitle")}</h1>
        {canEdit ? (
          <Link to="/admin/perfiles/nuevo" className="button">
            <Plus aria-hidden="true" size={18} />
            {text("createProfile")}
          </Link>
        ) : null}
      </div>
      {error ? (
        <p className="alert" role="alert">
          {describeProfileError(error)}
        </p>
      ) : null}
      {profiles === null && !error ? <p>{text("profilesLoading")}</p> : null}
      {profiles && profiles.length === 0 ? <p>{text("profilesEmpty")}</p> : null}
      {profiles && profiles.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{text("profileCode")}</th>
                <th>{text("profileName")}</th>
                <th>{text("datasetStatus")}</th>
                <th>{text("actionsColumn")}</th>
              </tr>
            </thead>
            <tbody>
              {profiles.map((profile) => (
                <tr key={profile.id}>
                  <th scope="row">{profile.code}</th>
                  <td>{profile.name}</td>
                  <td>
                    <StatusBadge tone={profile.isActive ? "ok" : "muted"}>
                      {profile.isActive ? text("userActive") : text("userInactive")}
                    </StatusBadge>
                  </td>
                  <td>
                    <IconLink label={text("profileDetail")} to={`/admin/perfiles/${profile.id}`}>
                      <Eye aria-hidden="true" size={18} />
                    </IconLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}

import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router";
import { BackLink } from "../../components/BackLink.tsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { StatusBadge } from "../../components/StatusBadge.tsx";
import { useToasts } from "../../components/toast-context.ts";
import { text } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeUserError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import { parseProfiles, parseUser, type AccessProfile, type AccessUser } from "./api.ts";

export function UserDetailPage() {
  const { userId } = useParams();
  const id = Number(userId);
  const { callApi, refresh } = useAuth();
  const toasts = useToasts();
  const [user, setUser] = useState<AccessUser | null>(null);
  const [profiles, setProfiles] = useState<AccessProfile[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [confirm, setConfirm] = useState<"status" | number | null>(null);
  const [pending, setPending] = useState(false);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const [detail, catalog] = await Promise.all([
          callApi({ path: `/api/v1/users/${id}`, signal }),
          callApi({ path: "/api/v1/profiles", signal }),
        ]);
        if (signal.aborted) {
          return;
        }
        setUser(parseUser(detail));
        setProfiles(parseProfiles(catalog));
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
    [callApi, id],
  );

  useEffect(() => {
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function changeStatus() {
    if (!user) {
      return;
    }
    setPending(true);
    try {
      const saved = parseUser(
        await callApi({
          method: "PATCH",
          path: `/api/v1/users/${user.id}/status`,
          body: { is_active: !user.isActive },
        }),
      );
      setUser(saved);
      setConfirm(null);
      toasts.success(text("userSaved"));
      await refresh();
    } catch (caught) {
      toasts.error(describeUserError(asApiError(caught)));
    } finally {
      setPending(false);
    }
  }

  async function changeProfile(profileId: number, assign: boolean) {
    if (!user) {
      return;
    }
    setPending(true);
    try {
      const saved = parseUser(
        await callApi({
          method: assign ? "PUT" : "DELETE",
          path: `/api/v1/users/${user.id}/profiles/${profileId}`,
        }),
      );
      setUser(saved);
      setConfirm(null);
      toasts.success(text("userSaved"));
      await refresh();
    } catch (caught) {
      toasts.error(describeUserError(asApiError(caught)));
    } finally {
      setPending(false);
    }
  }

  if (!Number.isInteger(id) || id < 1) {
    return <p className="alert">{text("userMissing")}</p>;
  }

  const assigned = new Set(user?.profiles.map((profile) => profile.id) ?? []);

  return (
    <section className="panel">
      <div className="toolbar">
        <div className="row-actions">
          <BackLink to="/admin/usuarios" />
          <h1>{user ? (user.displayName ?? user.subject) : text("usersTitle")}</h1>
        </div>
      </div>
      {error ? (
        <p className="alert" role="alert">
          {describeUserError(error)}
        </p>
      ) : null}
      {user ? (
        <>
          <dl className="facts">
            <dt>{text("userEmail")}</dt>
            <dd>{user.email ?? "—"}</dd>
            <dt>{text("subject")}</dt>
            <dd>{user.subject}</dd>
            <dt>{text("datasetStatus")}</dt>
            <dd>
              <StatusBadge tone={user.isActive ? "ok" : "muted"}>
                {user.isActive ? text("userActive") : text("userInactive")}
              </StatusBadge>
            </dd>
            <dt>{text("permissions")}</dt>
            <dd>
              {user.permissions.length === 0 ? text("userNoPermissions") : user.permissions.join(", ")}
            </dd>
          </dl>
          <div className="actions">
            <button type="button" className="button secondary" onClick={() => setConfirm("status")}>
              {user.isActive ? text("disableUser") : text("enableUser")}
            </button>
          </div>
          <h2>{text("userProfiles")}</h2>
          {profiles.length === 0 ? <p>{text("userNoProfiles")}</p> : null}
          {profiles.length > 0 ? (
            <div className="table-wrap">
              <table className="assign-table">
                <thead>
                  <tr>
                    <th scope="col">{text("profileColumn")}</th>
                    <th scope="col" className="assign-col">
                      {text("assignedColumn")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {profiles.map((profile) => {
                    const checked = assigned.has(profile.id);
                    const inputId = `user-profile-${profile.id}`;
                    return (
                      <tr key={profile.id}>
                        <td>
                          <label htmlFor={inputId}>{profile.name}</label>
                        </td>
                        <td className="assign-col">
                          <input
                            id={inputId}
                            type="checkbox"
                            checked={checked}
                            aria-label={profile.name}
                            disabled={pending}
                            onChange={(event) => {
                              if (event.target.checked) {
                                void changeProfile(profile.id, true);
                                return;
                              }
                              setConfirm(profile.id);
                            }}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      ) : null}
      {confirm === "status" && user ? (
        <ConfirmDialog
          title={user.isActive ? text("disableUserTitle") : text("enableUserTitle")}
          description={user.isActive ? text("disableUserBody") : text("enableUserBody")}
          confirmLabel={user.isActive ? text("disableUser") : text("enableUser")}
          pending={pending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => void changeStatus()}
        />
      ) : null}
      {typeof confirm === "number" ? (
        <ConfirmDialog
          title={text("removeProfileTitle")}
          description={text("removeProfileBody")}
          confirmLabel={text("removeProfile")}
          pending={pending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => void changeProfile(confirm, false)}
        />
      ) : null}
    </section>
  );
}

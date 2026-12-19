import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router";
import { BackLink } from "../../components/BackLink.tsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { StatusBadge } from "../../components/StatusBadge.tsx";
import { useToasts } from "../../components/toast-context.ts";
import { text } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeProfileError } from "../auth/error-text.ts";
import { permissionLabel } from "../auth/permissions.ts";
import { useAuth } from "../auth/auth-state.ts";
import { parsePermissions, parseProfile, type AccessProfile, type PermissionItem } from "./api.ts";

export function ProfileDetailPage() {
  const { profileId } = useParams();
  const creating = profileId === undefined;
  const id = Number(profileId);
  const navigate = useNavigate();
  const { callApi, refresh, permissions: callerPermissions } = useAuth();
  const toasts = useToasts();
  const [profile, setProfile] = useState<AccessProfile | null>(null);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);
  const [busyPermission, setBusyPermission] = useState<string | null>(null);
  const [statusConfirm, setStatusConfirm] = useState(false);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const catalog = await callApi({ path: "/api/v1/permissions", signal });
        if (signal.aborted) {
          return;
        }
        setPermissions(parsePermissions(catalog));
        if (!creating) {
          const detail = parseProfile(await callApi({ path: `/api/v1/profiles/${id}`, signal }));
          if (signal.aborted) {
            return;
          }
          setProfile(detail);
          setName(detail.name);
          setDescription(detail.description ?? "");
        }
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
    [callApi, creating, id],
  );

  useEffect(() => {
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      const trimmedDescription = description.trim();
      if (creating) {
        const created = parseProfile(
          await callApi({
            method: "POST",
            path: "/api/v1/profiles",
            body: {
              code: code.trim(),
              name: name.trim(),
              description: trimmedDescription === "" ? null : trimmedDescription,
            },
          }),
        );
        toasts.success(text("profileCreated"));
        navigate(`/admin/perfiles/${created.id}`);
      } else {
        const saved = parseProfile(
          await callApi({
            method: "PATCH",
            path: `/api/v1/profiles/${id}`,
            body: {
              name: name.trim(),
              description: trimmedDescription === "" ? null : trimmedDescription,
            },
          }),
        );
        setProfile(saved);
        toasts.success(text("profileSaved"));
        await refresh();
      }
    } catch (caught) {
      toasts.error(describeProfileError(asApiError(caught)));
    } finally {
      setPending(false);
    }
  }

  async function changeStatus() {
    if (!profile) {
      return;
    }
    setPending(true);
    try {
      const saved = parseProfile(
        await callApi({
          method: "PATCH",
          path: `/api/v1/profiles/${profile.id}`,
          body: { is_active: !profile.isActive },
        }),
      );
      setProfile(saved);
      setStatusConfirm(false);
      toasts.success(text("profileSaved"));
      await refresh();
    } catch (caught) {
      toasts.error(describeProfileError(asApiError(caught)));
    } finally {
      setPending(false);
    }
  }

  async function changePermission(permission: string, assign: boolean) {
    if (busyPermission !== null) {
      return;
    }
    setBusyPermission(permission);
    try {
      const saved = parseProfile(
        await callApi({
          method: assign ? "PUT" : "DELETE",
          path: `/api/v1/profiles/${id}/permissions/${encodeURIComponent(permission)}`,
        }),
      );
      setProfile(saved);
      toasts.success(text("profileSaved"));
      await refresh();
    } catch (caught) {
      toasts.error(describeProfileError(asApiError(caught)));
    } finally {
      setBusyPermission(null);
    }
  }

  if (!creating && (!Number.isInteger(id) || id < 1)) {
    return <p className="alert">{text("profileMissing")}</p>;
  }

  const assigned = new Set(profile?.permissions ?? []);
  const orderedPermissions = [...permissions].sort((left, right) => left.code.localeCompare(right.code));

  return (
    <section className="panel">
      <div className="toolbar">
        <div className="row-actions">
          <BackLink to="/admin/perfiles" />
          <h1>{creating ? text("createProfile") : (profile?.name ?? text("profilesTitle"))}</h1>
        </div>
      </div>
      {error ? (
        <p className="alert" role="alert">
          {describeProfileError(error)}
        </p>
      ) : null}
      <form className="form" onSubmit={(event) => void save(event)}>
        {creating ? (
          <label className="field">
            {text("profileCode")}
            <input value={code} onChange={(event) => setCode(event.target.value)} required />
          </label>
        ) : null}
        <label className="field">
          {text("profileName")}
          <input value={name} onChange={(event) => setName(event.target.value)} required />
        </label>
        <label className="field">
          {text("profileDescription")}
          <input value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <div className="actions">
          <button type="submit" className="button" disabled={pending}>
            {creating ? text("createProfile") : text("save")}
          </button>
        </div>
      </form>
      {!creating && profile ? (
        <>
          <dl className="facts">
            <dt>{text("profileCode")}</dt>
            <dd>{profile.code}</dd>
            <dt>{text("datasetStatus")}</dt>
            <dd>
              <StatusBadge tone={profile.isActive ? "ok" : "muted"}>
                {profile.isActive ? text("userActive") : text("userInactive")}
              </StatusBadge>
            </dd>
          </dl>
          <div className="actions">
            <button type="button" className="button secondary" onClick={() => setStatusConfirm(true)}>
              {profile.isActive ? text("deactivateProfile") : text("activateProfile")}
            </button>
          </div>
          <h2>{text("profilePermissions")}</h2>
          <div className="table-wrap">
            <table className="assign-table">
              <thead>
                <tr>
                  <th scope="col" className="assign-col">
                    {text("assignedColumn")}
                  </th>
                  <th scope="col">{text("permissionColumn")}</th>
                  <th scope="col">{text("profileCode")}</th>
                </tr>
              </thead>
              <tbody>
                {orderedPermissions.map((permission) => {
                  const checked = assigned.has(permission.code);
                  const canAssign = callerPermissions.includes(permission.code);
                  const inputId = `profile-permission-${permission.code}`;
                  const label = permissionLabel(permission.code);
                  return (
                    <tr key={permission.code}>
                      <td className="assign-col">
                        <input
                          id={inputId}
                          type="checkbox"
                          checked={checked}
                          aria-label={label}
                          disabled={busyPermission !== null || (!checked && !canAssign)}
                          onChange={(event) => void changePermission(permission.code, event.target.checked)}
                        />
                      </td>
                      <td>
                        <label htmlFor={inputId}>{label}</label>
                      </td>
                      <td>
                        <code>{permission.code}</code>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
      {statusConfirm && profile ? (
        <ConfirmDialog
          title={profile.isActive ? text("deactivateProfileTitle") : text("activateProfileTitle")}
          description={profile.isActive ? text("deactivateProfileBody") : text("activateProfileBody")}
          confirmLabel={profile.isActive ? text("deactivateProfile") : text("activateProfile")}
          pending={pending}
          onCancel={() => setStatusConfirm(false)}
          onConfirm={() => void changeStatus()}
        />
      ) : null}
    </section>
  );
}

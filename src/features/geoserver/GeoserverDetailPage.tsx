import { BookOpen, ExternalLink, FileJson, FolderOpen, Globe, Plug, Power, PowerOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { IconAnchor, IconButton } from "../../components/IconButton.tsx";
import { useToasts } from "../../components/toast-context.ts";
import { formatTimestamp } from "../../i18n/format.ts";
import { text } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeGeoserverError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import { ActionMenu } from "../publications/OgcServices.tsx";
import {
  geoserverAccessPath,
  geoserverInstancePath,
  parseGeoserver,
  parseGeoserverAccess,
  parseGeoserverVerify,
  parseWorkspaces,
  type GeoserverAccess,
  type GeoserverInstance,
  type GeoserverVerify,
} from "./api.ts";
import { GeoserverForm, type GeoserverDraft, type GeoserverSubmission } from "./GeoserverForm.tsx";

type Busy = "verify" | "status" | "save" | "credential" | "workspaces";
type ConfirmKind = "activate" | "deactivate" | "credential";

export function GeoserverDetailPage() {
  const params = useParams();
  const id = routeId(params.instanceId);
  const location = useLocation();
  const { callApi } = useAuth();
  const toasts = useToasts();
  const [instance, setInstance] = useState<GeoserverInstance | null>(null);
  const [loading, setLoading] = useState(id !== null);
  const [error, setError] = useState<ApiError | null>(null);
  const [report, setReport] = useState<GeoserverVerify | null>(null);
  const [workspaces, setWorkspaces] = useState<string[] | null>(null);
  const [access, setAccess] = useState<GeoserverAccess | null>(null);
  const [accessLoading, setAccessLoading] = useState(false);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null);
  const [credential, setCredential] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(
    async (signal: AbortSignal) => {
      if (id === null) {
        return;
      }
      try {
        const next = parseGeoserver(await callApi({ path: geoserverInstancePath(id), signal }));
        if (signal.aborted) {
          return;
        }
        setInstance(next);
        setError(null);
        setLoading(false);
      } catch (caught) {
        if (signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind === "unauthorized") {
          return;
        }
        setError(apiError);
        setLoading(false);
      }
    },
    [callApi, id],
  );

  useEffect(() => {
    if (location.state === "created") {
      toasts.success(text("geoserverCreated"));
    }
  }, [location.state, toasts]);

  useEffect(() => {
    if (id === null) {
      return;
    }
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [id, load, reloadKey]);

  useEffect(() => {
    if (id === null || instance === null) {
      return;
    }
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    setAccessLoading(true);
    void callApi({ path: geoserverAccessPath(id), signal: controller.signal })
      .then((payload) => {
        if (!controller.signal.aborted) {
          setAccess(parseGeoserverAccess(payload));
          setAccessLoading(false);
        }
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind !== "unauthorized") {
          setAccess(null);
        }
        setAccessLoading(false);
      });
    return () => controller.abort();
  }, [callApi, id, instance]);

  async function run(kind: Busy, action: () => Promise<void>) {
    setBusy(kind);
    try {
      await action();
    } catch (caught) {
      if (isAbortError(caught)) {
        return;
      }
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describeGeoserverError(apiError));
      }
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }

  function save(submission: GeoserverSubmission) {
    if (submission.mode !== "edit" || !instance) {
      return;
    }
    const changes = updatePayload(instance, submission.draft);
    if (!changes) {
      toasts.success(text("noChanges"));
      return;
    }
    void run("save", async () => {
      const saved = parseGeoserver(
        await callApi({
          method: "PATCH",
          path: geoserverInstancePath(instance.id),
          body: changes,
        }),
      );
      setInstance(saved);
      toasts.success(text("geoserverSaved"));
    });
  }

  if (id === null) {
    return (
      <section className="panel">
        <h1>{text("geoserverTitle")}</h1>
        <p className="alert" role="alert">
          {text("geoserverMissing")}
        </p>
        <Link to="/admin/geoserver">{text("backToGeoserver")}</Link>
      </section>
    );
  }

  return (
    <section className="panel">
      <p>
        <Link to="/admin/geoserver">{text("backToGeoserver")}</Link>
      </p>
      <h1>{instance ? instance.name : text("geoserverTitle")}</h1>
      {error ? (
        <div className="panel">
          <p className="alert" role="alert">
            {describeGeoserverError(error)}
          </p>
          {error.code !== "not_found" ? (
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setLoading(true);
                setError(null);
                setReloadKey((current) => current + 1);
              }}
            >
              {text("retry")}
            </button>
          ) : null}
        </div>
      ) : null}
      {loading ? <p role="status">{text("geoserverLoading")}</p> : null}
      {instance ? (
        <>
          <dl className="facts">
            <dt>{text("geoserverUrl")}</dt>
            <dd>{instance.baseUrl}</dd>
            <dt>{text("username")}</dt>
            <dd>{instance.username ?? text("usernameMissing")}</dd>
            <dt>{text("connectionStatus")}</dt>
            <dd>
              <span className={instance.isActive ? "badge active" : "badge"}>
                {instance.isActive ? text("statusActive") : text("statusInactive")}
              </span>
            </dd>
            <dt>{text("availability")}</dt>
            <dd>{labelAvailability(instance.availabilityStatus)}</dd>
            <dt>{text("lastCheckedAt")}</dt>
            <dd>
              {instance.lastCheckedAt ? (
                <time dateTime={instance.lastCheckedAt}>{formatTimestamp(instance.lastCheckedAt)}</time>
              ) : (
                text("neverChecked")
              )}
            </dd>
          </dl>

          <section className="panel" aria-labelledby="geoserver-access-heading">
            <h2 id="geoserver-access-heading">{text("geoserverExternalAccess")}</h2>
            <p className="access-hint">{text("geoserverExternalHint")}</p>
            {accessLoading ? <p role="status">{text("geoserverAccessLoading")}</p> : null}
            {access ? <ExternalAccess access={access} /> : null}
          </section>

          <section className="panel">
            <h2>{text("verifyGeoserver")}</h2>
            {report ? (
              <p>
                {report.version
                  ? `${text("geoserverVerified")} ${report.version}`
                  : text("geoserverVerified")}
              </p>
            ) : null}
            <div className="actions">
              <IconButton
                label={busy === "verify" ? text("verifying") : text("verifyGeoserver")}
                disabled={busy !== null}
                onClick={() =>
                  void run("verify", async () => {
                    setReport(null);
                    const next = parseGeoserverVerify(
                      await callApi({
                        method: "POST",
                        path: `${geoserverInstancePath(instance.id)}/verify`,
                      }),
                    );
                    setReport(next);
                    toasts.success(text("geoserverVerified"));
                    setInstance(
                      parseGeoserver(await callApi({ path: geoserverInstancePath(instance.id) })),
                    );
                  })
                }
              >
                <Plug aria-hidden="true" size={18} />
              </IconButton>
              <IconButton
                label={text("listWorkspaces")}
                disabled={busy !== null}
                onClick={() =>
                  void run("workspaces", async () => {
                    const names = parseWorkspaces(
                      await callApi({
                        path: `${geoserverInstancePath(instance.id)}/workspaces`,
                      }),
                    );
                    setWorkspaces(names);
                  })
                }
              >
                <FolderOpen aria-hidden="true" size={18} />
              </IconButton>
              {instance.isActive ? (
                <IconButton
                  label={text("deactivate")}
                  disabled={busy !== null}
                  onClick={() => setConfirm("deactivate")}
                >
                  <PowerOff aria-hidden="true" size={18} />
                </IconButton>
              ) : (
                <IconButton
                  label={text("activate")}
                  disabled={busy !== null}
                  onClick={() => setConfirm("activate")}
                >
                  <Power aria-hidden="true" size={18} />
                </IconButton>
              )}
            </div>
            {workspaces ? (
              workspaces.length === 0 ? (
                <p className="pending">{text("workspacesEmpty")}</p>
              ) : (
                <ul>
                  {workspaces.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              )
            ) : null}
            {confirm === "activate" ? (
              <ConfirmDialog
                title={text("activateGeoserverTitle")}
                description={text("activateGeoserverBody")}
                confirmLabel={text("activate")}
                pending={busy !== null}
                onCancel={() => setConfirm(null)}
                onConfirm={() =>
                  void run("status", async () => {
                    const saved = parseGeoserver(
                      await callApi({
                        method: "PATCH",
                        path: `${geoserverInstancePath(instance.id)}/status`,
                        body: { is_active: true },
                      }),
                    );
                    setInstance(saved);
                    toasts.success(text("geoserverSaved"));
                  })
                }
              />
            ) : null}
            {confirm === "deactivate" ? (
              <ConfirmDialog
                title={text("deactivateGeoserverTitle")}
                description={text("deactivateGeoserverBody")}
                confirmLabel={text("deactivate")}
                pending={busy !== null}
                onCancel={() => setConfirm(null)}
                onConfirm={() =>
                  void run("status", async () => {
                    const saved = parseGeoserver(
                      await callApi({
                        method: "PATCH",
                        path: `${geoserverInstancePath(instance.id)}/status`,
                        body: { is_active: false },
                      }),
                    );
                    setInstance(saved);
                    toasts.success(text("geoserverSaved"));
                  })
                }
              />
            ) : null}
          </section>

          <section className="panel">
            <h2>{text("editGeoserver")}</h2>
            <GeoserverForm
              key={`${instance.updatedAt}:${instance.name}:${instance.baseUrl}:${instance.username ?? ""}`}
              mode="edit"
              initial={draftFromInstance(instance)}
              pending={busy !== null}
              onSubmit={save}
            />
          </section>

          <section className="panel">
            <h2>{text("replaceCredential")}</h2>
            <form
              className="form"
              onSubmit={(event) => {
                event.preventDefault();
                if (credential === "") {
                  toasts.error(text("geoserverRequired"));
                  return;
                }
                setConfirm("credential");
              }}
            >
              <label className="field" htmlFor="geoserver-credential">
                <span>{text("password")}</span>
                <input
                  id="geoserver-credential"
                  type="password"
                  autoComplete="new-password"
                  value={credential}
                  disabled={busy !== null}
                  onChange={(event) => setCredential(event.target.value)}
                />
              </label>
              <div className="actions">
                <button type="submit" className="button secondary" disabled={busy !== null}>
                  {text("replaceCredential")}
                </button>
              </div>
            </form>
            {confirm === "credential" ? (
              <ConfirmDialog
                title={text("replaceCredentialTitle")}
                description={text("replaceGeoserverCredentialBody")}
                confirmLabel={text("replace")}
                pending={busy !== null}
                onCancel={() => setConfirm(null)}
                onConfirm={() =>
                  void run("credential", async () => {
                    const saved = parseGeoserver(
                      await callApi({
                        method: "POST",
                        path: `${geoserverInstancePath(instance.id)}/credential`,
                        body: { password: credential },
                      }),
                    );
                    setCredential("");
                    setInstance(saved);
                    toasts.success(text("geoserverCredentialReplaced"));
                  })
                }
              />
            ) : null}
          </section>
        </>
      ) : null}
    </section>
  );
}

function ExternalAccess({ access }: { access: GeoserverAccess }) {
  const hasOgc = Boolean(access.documentationUrl || access.openapiUrl || access.apiUrl);
  if (!access.webUrl && !hasOgc) {
    return <p className="pending">{text("geoserverAccessEmpty")}</p>;
  }
  return (
    <ul className="service-list">
      {access.webUrl ? (
        <li className="service-row">
          <div className="service-copy">
            <span className="service-name">{text("geoserver")}</span>
          </div>
          <div className="service-actions">
            <IconAnchor label={text("openGeoserverWeb")} href={access.webUrl}>
              <ExternalLink aria-hidden="true" size={18} />
            </IconAnchor>
          </div>
        </li>
      ) : null}
      {hasOgc ? (
        <li className="service-row">
          <div className="service-copy">
            <span className="service-name">{text("publicationOgcApi")}</span>
          </div>
          <div className="service-actions">
            {access.documentationUrl ? (
              <IconAnchor label={text("openApiDocumentation")} href={access.documentationUrl}>
                <BookOpen aria-hidden="true" size={18} />
              </IconAnchor>
            ) : access.apiUrl ? (
              <IconAnchor label={text("openOgcApi")} href={access.apiUrl}>
                <Globe aria-hidden="true" size={18} />
              </IconAnchor>
            ) : null}
            {access.openapiUrl ? (
              <ActionMenu label={text("ogcApiMoreActions")}>
                <IconAnchor label={text("openOpenApi")} href={access.openapiUrl}>
                  <FileJson aria-hidden="true" size={18} />
                </IconAnchor>
              </ActionMenu>
            ) : null}
          </div>
        </li>
      ) : null}
    </ul>
  );
}

function labelAvailability(status: string): string {
  if (status === "AVAILABLE") {
    return text("availabilityAvailable");
  }
  if (status === "UNAVAILABLE") {
    return text("availabilityUnavailable");
  }
  return text("availabilityUnknown");
}

function draftFromInstance(instance: GeoserverInstance): GeoserverDraft {
  return {
    name: instance.name,
    baseUrl: instance.baseUrl,
    username: instance.username ?? "",
    password: "",
  };
}

function updatePayload(
  instance: GeoserverInstance,
  draft: GeoserverDraft,
): { name?: string; base_url?: string; username?: string } | null {
  const changes: { name?: string; base_url?: string; username?: string } = {};
  if (draft.name.trim() !== instance.name) {
    changes.name = draft.name.trim();
  }
  if (draft.baseUrl.trim() !== instance.baseUrl) {
    changes.base_url = draft.baseUrl.trim();
  }
  if (draft.username.trim() !== (instance.username ?? "")) {
    changes.username = draft.username.trim();
  }
  return Object.keys(changes).length === 0 ? null : changes;
}

function routeId(value: string | undefined): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) {
    return null;
  }
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

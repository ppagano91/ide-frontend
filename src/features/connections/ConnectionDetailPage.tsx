import { Plug, Power, PowerOff, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { IconButton } from "../../components/IconButton.tsx";
import { useToasts } from "../../components/toast-context.ts";
import { formatTimestamp } from "../../i18n/format.ts";
import { text, type MessageKey } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import {
  dataSourcePath,
  parseConnectivity,
  parseDataSource,
  type ConnectivityReport,
  type DataSource,
} from "./api.ts";
import { ConnectionForm, type ConnectionSubmission } from "./ConnectionForm.tsx";
import { SchemaSection } from "./SchemaSection.tsx";
import { credentialProblem, draftFromSource, updatePayload } from "./fields.ts";

type Busy = "verify" | "status" | "save" | "credential" | "delete";
type ConfirmKind = "activate" | "deactivate" | "credential" | "delete";

export function ConnectionDetailPage() {
  const params = useParams();
  const id = routeId(params.sourceId);
  const navigate = useNavigate();
  const location = useLocation();
  const { callApi } = useAuth();
  const toasts = useToasts();
  const [source, setSource] = useState<DataSource | null>(null);
  const [loading, setLoading] = useState(id !== null);
  const [error, setError] = useState<ApiError | null>(null);
  const [report, setReport] = useState<ConnectivityReport | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null);
  const [credential, setCredential] = useState("");
  const [credentialMessage, setCredentialMessage] = useState<MessageKey | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(
    async (signal: AbortSignal) => {
      if (id === null) {
        return;
      }
      try {
        const next = parseDataSource(await callApi({ path: dataSourcePath(id), signal }));
        if (signal.aborted) {
          return;
        }
        setSource(next);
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
      toasts.success(text("connectionCreated"));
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
        toasts.error(describeError(apiError));
      }
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }

  function save(submission: ConnectionSubmission) {
    if (submission.mode !== "edit" || !source) {
      return;
    }
    const changes = updatePayload(source, submission.draft);
    if (!changes) {
      toasts.success(text("noChanges"));
      return;
    }
    const wasActive = source.isActive;
    void run("save", async () => {
      const saved = parseDataSource(
        await callApi({
          method: "PATCH",
          path: dataSourcePath(source.id),
          body: changes,
        }),
      );
      setSource(saved);
      toasts.success(text(wasActive && !saved.isActive ? "connectionDeactivated" : "connectionSaved"));
    });
  }

  function askCredentialReplace() {
    const problem = credentialProblem(credential);
    setCredentialMessage(problem);
    if (!problem) {
      setConfirm("credential");
    }
  }

  if (id === null) {
    return <MissingConnection />;
  }

  return (
    <section className="panel">
      <p>
        <Link to="/admin/conexiones">{text("backToConnections")}</Link>
      </p>
      <h1>{source ? source.name : text("connectionsTitle")}</h1>
      {error ? (
        <div className="panel">
          <p className="alert" role="alert">
            {describeError(error)}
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
      {loading ? <p role="status">{text("connectionsLoading")}</p> : null}
      {source ? (
        <>
          <dl className="facts">
            <dt>{text("destination")}</dt>
            <dd>
              {source.host}:{source.port}
            </dd>
            <dt>{text("databaseName")}</dt>
            <dd>{source.databaseName}</dd>
            <dt>{text("username")}</dt>
            <dd>{source.username}</dd>
            <dt>{text("connectionStatus")}</dt>
            <dd>
              <span className={source.isActive ? "badge active" : "badge"}>
                {source.isActive ? text("statusActive") : text("statusInactive")}
              </span>
            </dd>
            <dt>{text("credentialReference")}</dt>
            <dd>
              {source.credentialReference ? (
                <code>{source.credentialReference}</code>
              ) : (
                text("credentialMissing")
              )}
            </dd>
            <dt>{text("createdAt")}</dt>
            <dd>
              <time dateTime={source.createdAt}>{formatTimestamp(source.createdAt)}</time>
            </dd>
            <dt>{text("updatedAt")}</dt>
            <dd>
              <time dateTime={source.updatedAt}>{formatTimestamp(source.updatedAt)}</time>
            </dd>
          </dl>

          <SchemaSection source={source} />

          <section className="panel">
            <h2>{text("verifyConnection")}</h2>
            {report ? (
              <dl className="verify-facts">
                <div>
                  <dt>{text("serverVersion")}</dt>
                  <dd>{report.serverVersion}</dd>
                </div>
                <div>
                  <dt>PostGIS</dt>
                  <dd>{report.postgisAvailable ? text("postgisAvailable") : text("postgisUnavailable")}</dd>
                </div>
              </dl>
            ) : null}
            <div className="actions">
              <IconButton
                label={busy === "verify" ? text("verifying") : text("verifyConnection")}
                disabled={busy !== null}
                onClick={() =>
                  void run("verify", async () => {
                    setReport(null);
                    const next = parseConnectivity(
                      await callApi({
                        method: "POST",
                        path: `${dataSourcePath(source.id)}/verify`,
                      }),
                    );
                    setReport(next);
                    toasts.success(text("connectionVerified"));
                    const refreshed = parseDataSource(
                      await callApi({ path: dataSourcePath(source.id) }),
                    );
                    setSource(refreshed);
                  })
                }
              >
                <Plug aria-hidden="true" size={18} />
              </IconButton>
              {source.isActive ? (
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
            {confirm === "activate" ? (
              <ConfirmDialog
                title={text("activateTitle")}
                description={text("activateBody")}
                confirmLabel={text("activate")}
                pending={busy !== null}
                onCancel={() => setConfirm(null)}
                onConfirm={() =>
                  void run("status", async () => {
                    const saved = parseDataSource(
                      await callApi({
                        method: "PATCH",
                        path: `${dataSourcePath(source.id)}/status`,
                        body: { is_active: true },
                      }),
                    );
                    setSource(saved);
                    toasts.success(text("connectionSaved"));
                  })
                }
              />
            ) : null}
            {confirm === "deactivate" ? (
              <ConfirmDialog
                title={text("deactivateTitle")}
                description={text("deactivateBody")}
                confirmLabel={text("deactivate")}
                pending={busy !== null}
                onCancel={() => setConfirm(null)}
                onConfirm={() =>
                  void run("status", async () => {
                    const saved = parseDataSource(
                      await callApi({
                        method: "PATCH",
                        path: `${dataSourcePath(source.id)}/status`,
                        body: { is_active: false },
                      }),
                    );
                    setSource(saved);
                    toasts.success(text("connectionSaved"));
                  })
                }
              />
            ) : null}
          </section>

          <section className="panel">
            <h2>{text("editConnection")}</h2>
            <ConnectionForm
              key={`${source.updatedAt}:${source.name}:${source.host}:${source.port}:${source.databaseName}:${source.username}`}
              mode="edit"
              initial={draftFromSource(source)}
              pending={busy !== null}
              onSubmit={save}
            />
          </section>

          <section className="panel">
            <h2>{text("replaceCredential")}</h2>
            <p className="hint">{text("replaceCredentialHint")}</p>
            {credentialMessage ? (
              <p className="alert" role="alert">
                {text(credentialMessage)}
              </p>
            ) : null}
            <form
              className="form"
              onSubmit={(event) => {
                event.preventDefault();
                askCredentialReplace();
              }}
            >
              <label className="field" htmlFor="replace-credential">
                <span>{text("password")}</span>
                <input
                  id="replace-credential"
                  name="replace-credential"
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
                description={text("replaceCredentialBody")}
                confirmLabel={text("replaceCredential")}
                pending={busy !== null}
                onCancel={() => setConfirm(null)}
                onConfirm={() =>
                  void run("credential", async () => {
                    const saved = parseDataSource(
                      await callApi({
                        method: "POST",
                        path: `${dataSourcePath(source.id)}/credential`,
                        body: { password: credential },
                      }),
                    );
                    setCredential("");
                    setSource(saved);
                    toasts.success(text("connectionDeactivated"));
                  })
                }
              />
            ) : null}
          </section>

          <section className="panel">
            <h2>{text("deleteConnection")}</h2>
            <IconButton
              label={text("deleteConnection")}
              className="danger"
              disabled={busy !== null}
              onClick={() => setConfirm("delete")}
            >
              <Trash2 aria-hidden="true" size={18} />
            </IconButton>
            {confirm === "delete" ? (
              <ConfirmDialog
                title={text("deleteTitle")}
                description={text("deleteBody")}
                confirmLabel={text("deleteConnection")}
                pending={busy !== null}
                danger
                onCancel={() => setConfirm(null)}
                onConfirm={() =>
                  void run("delete", async () => {
                    await callApi({ method: "DELETE", path: dataSourcePath(source.id) });
                    navigate("/admin/conexiones", { replace: true, state: "deleted" });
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

function MissingConnection() {
  return (
    <section className="panel">
      <h1>{text("connectionsTitle")}</h1>
      <p className="alert" role="alert">
        {text("connectionMissing")}
      </p>
      <Link to="/admin/conexiones">{text("backToConnections")}</Link>
    </section>
  );
}

function routeId(value: string | undefined): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) {
    return null;
  }
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

import { Power, PowerOff, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { IconButton } from "../../components/IconButton.tsx";
import { useToasts } from "../../components/toast-context.ts";
import { text, type MessageKey } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import { hasAnyPermission, PERMISSIONS } from "../auth/permissions.ts";
import { discoveredSchemasPath, parseNamePage, type NamePage } from "../resources/api.ts";
import type { DataSource } from "./api.ts";
import {
  authorizedSchemaPath,
  authorizedSchemasPath,
  parseAuthorizedSchemas,
  schemaNameProblem,
  type AuthorizedSchema,
} from "./schemas-api.ts";

export function SchemaSection({ source }: { source: DataSource }) {
  const { callApi, permissions } = useAuth();
  const toasts = useToasts();
  const canDiscover = hasAnyPermission(permissions, [PERMISSIONS.dataResourcesDiscover]);
  const [schemas, setSchemas] = useState<AuthorizedSchema[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [name, setName] = useState("");
  const [nameProblem, setNameProblem] = useState<MessageKey | null>(null);
  const [pending, setPending] = useState(false);
  const [disableTarget, setDisableTarget] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [visible, setVisible] = useState<NamePage | null>(null);
  const [visibleError, setVisibleError] = useState<ApiError | null>(null);
  const [visibleLoading, setVisibleLoading] = useState(canDiscover && source.isActive);
  const [visibleReload, setVisibleReload] = useState(0);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const next = parseAuthorizedSchemas(
          await callApi({ path: authorizedSchemasPath(source.id), signal }),
        );
        if (signal.aborted) {
          return;
        }
        setSchemas(next);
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
    [callApi, source.id],
  );

  const loadVisible = useCallback(
    async (signal: AbortSignal) => {
      if (!canDiscover || !source.isActive) {
        return;
      }
      try {
        const page = parseNamePage(
          await callApi({ path: discoveredSchemasPath(source.id, 0), signal }),
        );
        if (signal.aborted) {
          return;
        }
        setVisible(page);
        setVisibleError(null);
        setVisibleLoading(false);
      } catch (caught) {
        if (signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind === "unauthorized") {
          return;
        }
        setVisibleError(apiError);
        setVisibleLoading(false);
      }
    },
    [callApi, canDiscover, source.id, source.isActive],
  );

  useEffect(() => {
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load, reloadKey]);

  useEffect(() => {
    if (!canDiscover || !source.isActive) {
      return;
    }
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void loadVisible(controller.signal);
    return () => controller.abort();
  }, [canDiscover, loadVisible, source.isActive, visibleReload]);

  async function enable(schemaName: string) {
    setPending(true);
    try {
      await callApi({
        method: "PUT",
        path: authorizedSchemaPath(source.id, schemaName),
        body: { is_enabled: true },
      });
      setName("");
      toasts.success(text("schemaEnabledNotice"));
      setReloadKey((current) => current + 1);
      setVisibleReload((current) => current + 1);
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describeError(apiError));
      }
    } finally {
      setPending(false);
    }
  }

  function submitNew(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = schemaNameProblem(name);
    setNameProblem(problem);
    if (!problem) {
      void enable(name.trim());
    }
  }

  async function disable(schemaName: string) {
    setPending(true);
    try {
      await callApi({
        method: "PUT",
        path: authorizedSchemaPath(source.id, schemaName),
        body: { is_enabled: false },
      });
      toasts.success(text("schemaDisabledNotice"));
      setReloadKey((current) => current + 1);
      setVisibleReload((current) => current + 1);
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describeError(apiError));
      }
    } finally {
      setPending(false);
      setDisableTarget(null);
    }
  }

  return (
    <section className="panel">
      <div className="toolbar">
        <div>
          <h2>{text("schemasTitle")}</h2>
          <p className="hint">{text("schemasIntro")}</p>
        </div>
        <IconButton
          label={text("refresh")}
          disabled={pending}
          onClick={() => {
            setLoading(true);
            setError(null);
            setReloadKey((current) => current + 1);
          }}
        >
          <RefreshCw aria-hidden="true" size={18} />
        </IconButton>
      </div>
      {error ? (
        <p className="alert" role="alert">
          {describeError(error)}
        </p>
      ) : null}
      {loading ? <p role="status">{text("schemasLoading")}</p> : null}
      {!loading && schemas && schemas.length === 0 ? <p className="pending">{text("schemasEmpty")}</p> : null}
      {!loading && schemas && schemas.length > 0 ? (
        <div className="table-wrap">
          <table>
            <caption className="sr-only">{text("schemasTitle")}</caption>
            <thead>
              <tr>
                <th scope="col">{text("schemaName")}</th>
                <th scope="col">{text("connectionStatus")}</th>
                <th scope="col" className="actions-col">
                  {text("schemaAction")}
                </th>
              </tr>
            </thead>
            <tbody>
              {schemas.map((schema) => (
                <tr key={schema.schemaName}>
                  <th scope="row">{schema.schemaName}</th>
                  <td>
                    <span className={schema.isEnabled ? "badge active" : "badge"}>
                      {schema.isEnabled ? text("schemaEnabled") : text("schemaDisabled")}
                    </span>
                  </td>
                  <td className="actions-col">
                    <div className="row-actions">
                    {schema.isEnabled ? (
                      <IconButton
                        label={text("disableSchema")}
                        disabled={pending}
                        onClick={() => setDisableTarget(schema.schemaName)}
                      >
                        <PowerOff aria-hidden="true" size={18} />
                      </IconButton>
                    ) : (
                      <IconButton
                        label={text("enableSchema")}
                        disabled={pending}
                        onClick={() => void enable(schema.schemaName)}
                      >
                        <Power aria-hidden="true" size={18} />
                      </IconButton>
                    )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {disableTarget ? (
        <ConfirmDialog
          title={text("disableSchemaTitle")}
          description={`${disableTarget}. ${text("disableSchemaBody")}`}
          confirmLabel={text("disableSchema")}
          pending={pending}
          onCancel={() => setDisableTarget(null)}
          onConfirm={() => void disable(disableTarget)}
        />
      ) : null}
      <form className="form" onSubmit={submitNew} noValidate>
        {nameProblem ? (
          <p className="alert" role="alert">
            {text(nameProblem)}
          </p>
        ) : null}
        <label className="field" htmlFor="schema-name">
          {text("schemaName")}
          <input
            id="schema-name"
            name="schema-name"
            value={name}
            disabled={pending}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="actions">
          <button type="submit" className="button" disabled={pending}>
            {pending ? text("working") : text("enableSchema")}
          </button>
        </div>
      </form>

      <section className="panel">
        <div className="toolbar">
          <h2>{text("visibleSchemas")}</h2>
          {canDiscover && source.isActive ? (
            <IconButton
              label={text("refresh")}
              onClick={() => {
                setVisibleLoading(true);
                setVisibleError(null);
                setVisibleReload((current) => current + 1);
              }}
            >
              <RefreshCw aria-hidden="true" size={18} />
            </IconButton>
          ) : null}
        </div>
        {!canDiscover ? <p>{text("discoverPermission")}</p> : null}
        {canDiscover && !source.isActive ? (
          <p className="alert" role="alert">
            {text("sourceInactive")}
          </p>
        ) : null}
        {canDiscover && source.isActive ? (
          <>
            {visibleError ? (
              <p className="alert" role="alert">
                {describeError(visibleError)}
              </p>
            ) : null}
            {visibleLoading ? <p role="status">{text("schemasLoading")}</p> : null}
            {!visibleLoading && visible && visible.total === 0 ? (
              <p className="pending">{text("visibleSchemasEmpty")}</p>
            ) : null}
            {!visibleLoading && visible && visible.items.length > 0 ? (
              <ul className="schema-list">
                {visible.items.map((schemaName) => (
                  <li key={schemaName}>{schemaName}</li>
                ))}
              </ul>
            ) : null}
            <div className="section-actions">
              <Link to={`/admin/recursos?source=${source.id}`} className="button">
                {text("discoverResources")}
              </Link>
            </div>
          </>
        ) : null}
      </section>
    </section>
  );
}

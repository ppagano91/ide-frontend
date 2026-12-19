import { Eye, Plug, Power, PowerOff, RefreshCw, TableProperties } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { IconButton, IconLink } from "../../components/IconButton.tsx";
import { StatusBadge } from "../../components/StatusBadge.tsx";
import { validationTone } from "../../components/validation-tone.ts";
import { useToasts } from "../../components/toast-context.ts";
import { formatTimestamp, pageRange } from "../../i18n/format.ts";
import { messages, text, type MessageKey } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { isRecord } from "../../services/api/json.ts";
import { describeResourceError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import { hasAnyPermission, PERMISSIONS } from "../auth/permissions.ts";
import { dataSourcesPath, parseDataSourcePage, type DataSource } from "../connections/api.ts";
import { objectTypeLabel } from "./api.ts";
import { ColumnBoard } from "./ColumnBoard.tsx";
import {
  outcomeLabel,
  parseColumnPage,
  parseQueryablePage,
  parseRegisteredPage,
  parseRegisteredResource,
  parseVerification,
  queryableResourcesPath,
  REGISTERED_PAGE_SIZE,
  registeredResourcePath,
  registeredResourcesPath,
  resourceColumnsPath,
  resourceStatusPath,
  resourceVerifyPath,
  validationLabel,
  type QueryablePage,
  type RegisteredPage,
  type RegisteredResource,
  type ResourceColumn,
} from "./catalog-api.ts";

export function RegisteredResources() {
  const { permissions } = useAuth();
  const canManage = hasAnyPermission(permissions, [PERMISSIONS.dataResourcesManage]);
  const canDiscover = hasAnyPermission(permissions, [PERMISSIONS.dataResourcesDiscover]);
  if (!canManage && canDiscover) {
    return <QueryableList />;
  }
  if (!canManage) {
    return (
      <p className="alert" role="alert">
        {text("managePermission")}
      </p>
    );
  }
  return <Catalog />;
}

function QueryableList() {
  const { callApi } = useAuth();
  const [page, setPage] = useState<QueryablePage | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const next = parseQueryablePage(
          await callApi({ path: queryableResourcesPath(0, null), signal }),
        );
        if (signal.aborted) {
          return;
        }
        setPage(next);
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
    <>
      <h2>{text("registeredSection")}</h2>
      {error ? (
        <p className="alert" role="alert">
          {describeResourceError(error)}
        </p>
      ) : null}
      {page && page.items.length === 0 ? <p>{text("noRegistered")}</p> : null}
      {page && page.items.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{text("schemaName")}</th>
                <th>{text("name")}</th>
                <th>{text("connectionLabel")}</th>
                <th>{text("datasetStatus")}</th>
                <th className="actions-col">{text("actionsColumn")}</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((resource) => (
                <tr key={resource.id}>
                  <th scope="row">{resource.schemaName}</th>
                  <td>{resource.objectName}</td>
                  <td>{resource.sourceName}</td>
                  <td>
                    <StatusBadge tone={resource.available ? "ok" : "muted"}>
                      {resource.available ? text("resourceActive") : text("resourceInactiveState")}
                    </StatusBadge>
                  </td>
                  <td className="actions-col">
                    {resource.available ? (
                      <IconLink label={text("queryRecords")} to={`/admin/registros?resource=${resource.id}`}>
                        <TableProperties aria-hidden="true" size={18} />
                      </IconLink>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}

function Catalog() {
  const [params] = useSearchParams();
  const resourceId = positiveId(params.get("resource"));
  if (resourceId !== null) {
    return <ResourceDetail key={resourceId} resourceId={resourceId} />;
  }
  return <ResourceList />;
}

function ResourceList() {
  const { callApi, permissions } = useAuth();
  const [params, setParams] = useSearchParams();
  const canList = hasAnyPermission(permissions, [PERMISSIONS.dataSourcesManage]);
  const sourceId = positiveId(params.get("source"));
  const [page, setPage] = useState<RegisteredPage | null>(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [reload, setReload] = useState(0);
  const [sources, setSources] = useState<DataSource[] | null>(null);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const next = parseRegisteredPage(
          await callApi({ path: registeredResourcesPath(offset, sourceId), signal }),
        );
        if (signal.aborted) {
          return;
        }
        setPage(next);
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
    [callApi, offset, sourceId],
  );

  useEffect(() => {
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load, reload]);

  useEffect(() => {
    if (!canList) {
      return;
    }
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void (async () => {
      try {
        const listed = parseDataSourcePage(
          await callApi({ path: dataSourcesPath(0, 100), signal: controller.signal }),
        );
        if (!controller.signal.aborted) {
          setSources(listed.items);
        }
      } catch (caught) {
        if (!controller.signal.aborted && !isAbortError(caught)) {
          setSources([]);
        }
      }
    })();
    return () => controller.abort();
  }, [callApi, canList]);

  return (
    <>
      <div className="toolbar">
        <div>
          <h2>{text("registeredSection")}</h2>
          <p>{text("registeredIntro")}</p>
        </div>
        <IconButton
          label={text("refresh")}
          onClick={() => {
            setLoading(true);
            setError(null);
            setReload((current) => current + 1);
          }}
        >
          <RefreshCw aria-hidden="true" size={18} />
        </IconButton>
      </div>
      {canList && sources ? (
        <label className="field" htmlFor="registered-source">
          {text("connectionLabel")}
          <select
            id="registered-source"
            value={sourceId === null ? "" : String(sourceId)}
            onChange={(event) => {
              setPage(null);
              setOffset(0);
              setLoading(true);
              setParams((current) => {
                const next = new URLSearchParams(current);
                if (event.target.value === "") {
                  next.delete("source");
                } else {
                  next.set("source", event.target.value);
                }
                next.delete("schema");
                next.delete("object");
                next.delete("resource");
                next.delete("column");
                return next;
              });
            }}
          >
            <option value="">{text("allConnections")}</option>
            {sources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {error ? (
        <p className="alert" role="alert">
          {describeResourceError(error)}
        </p>
      ) : null}
      {loading ? <p role="status">{text("registeredLoading")}</p> : null}
      {!loading && page && page.total === 0 ? <p className="pending">{text("noRegistered")}</p> : null}
      {!loading && page && page.items.length > 0 ? (
        <div className="table-wrap">
          <table>
            <caption className="sr-only">{text("registeredSection")}</caption>
            <thead>
              <tr>
                <th scope="col">{text("name")}</th>
                <th scope="col">{text("schemaName")}</th>
                <th scope="col">{text("objectType")}</th>
                <th scope="col">{text("connectionLabel")}</th>
                <th scope="col">{text("connectionStatus")}</th>
                <th scope="col">{text("validationStatus")}</th>
                <th scope="col" className="actions-col">
                  {text("actionsColumn")}
                </th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((resource) => {
                const label = objectTypeLabel(resource.objectType);
                const source = sources?.find((item) => item.id === resource.sourceId);
                const status = validationLabel(resource.validationStatus);
                return (
                  <tr key={resource.id}>
                    <th scope="row">{resource.objectName}</th>
                    <td>{resource.schemaName}</td>
                    <td>{label ? text(label) : resource.objectType}</td>
                    <td>{source ? source.name : String(resource.sourceId)}</td>
                    <td>
                      <StatusBadge tone={resource.isActive ? "ok" : "muted"}>
                        {resource.isActive ? text("resourceActive") : text("resourceInactiveState")}
                      </StatusBadge>
                    </td>
                    <td>
                      <StatusBadge tone={validationTone(resource.validationStatus)}>
                        {status ? text(status) : resource.validationStatus}
                      </StatusBadge>
                    </td>
                    <td className="actions-col">
                      <IconButton
                        label={text("viewRegistered")}
                        onClick={() =>
                          setParams((current) => {
                            const next = new URLSearchParams(current);
                            next.set("resource", String(resource.id));
                            next.delete("column");
                            return next;
                          })
                        }
                      >
                        <Eye aria-hidden="true" size={18} />
                      </IconButton>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
      {page && page.total > page.limit ? (
        <div className="toolbar">
          <p>{pageRange(page.offset, page.limit, page.total)}</p>
          <div className="actions">
            <button
              type="button"
              className="button secondary"
              disabled={page.offset === 0}
              onClick={() => {
                setLoading(true);
                setOffset((current) => Math.max(0, current - REGISTERED_PAGE_SIZE));
              }}
            >
              {text("previousPage")}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={page.offset + page.limit >= page.total}
              onClick={() => {
                setLoading(true);
                setOffset((current) => current + REGISTERED_PAGE_SIZE);
              }}
            >
              {text("nextPage")}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function ResourceDetail({ resourceId }: { resourceId: number }) {
  const { callApi, permissions } = useAuth();
  const canDiscover = hasAnyPermission(permissions, [PERMISSIONS.dataResourcesDiscover]);
  const [, setParams] = useSearchParams();
  const location = useLocation();
  const arrived = readNotice(location.state);
  const [resource, setResource] = useState<RegisteredResource | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [reload, setReload] = useState(0);
  const [columns, setColumns] = useState<ResourceColumn[] | null>(null);
  const [columnsError, setColumnsError] = useState<ApiError | null>(null);
  const [columnsLoading, setColumnsLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState<"activate" | "deactivate" | null>(null);
  const [sourceName, setSourceName] = useState<string | null>(null);
  const toasts = useToasts();
  const canListSources = hasAnyPermission(permissions, [PERMISSIONS.dataSourcesManage]);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const next = parseRegisteredResource(
          await callApi({ path: registeredResourcePath(resourceId), signal }),
        );
        if (signal.aborted) {
          return;
        }
        setResource(next);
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
    [callApi, resourceId],
  );

  useEffect(() => {
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load, reload]);

  const loadedId = resource === null ? null : resource.id;

  useEffect(() => {
    if (!canDiscover || loadedId === null) {
      return;
    }
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void (async () => {
      try {
        const page = parseColumnPage(
          await callApi({ path: resourceColumnsPath(loadedId), signal: controller.signal }),
        );
        if (controller.signal.aborted) {
          return;
        }
        setColumns(page.columns);
        setColumnsError(null);
        setColumnsLoading(false);
      } catch (caught) {
        if (controller.signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind === "unauthorized") {
          return;
        }
        setColumnsError(apiError);
        setColumnsLoading(false);
      }
    })();
    return () => controller.abort();
  }, [callApi, canDiscover, loadedId]);

  useEffect(() => {
    if (!arrived) {
      return;
    }
    toasts.success(arrived);
  }, [arrived, toasts]);

  useEffect(() => {
    if (!canListSources || !resource) {
      return;
    }
    const controller = new AbortController();
    const sourceId = resource.sourceId;
    // oxlint-disable-next-line react/set-state-in-effect
    void (async () => {
      try {
        const listed = parseDataSourcePage(
          await callApi({ path: dataSourcesPath(0, 100), signal: controller.signal }),
        );
        if (controller.signal.aborted) {
          return;
        }
        setSourceName(listed.items.find((item) => item.id === sourceId)?.name ?? null);
      } catch (caught) {
        if (!controller.signal.aborted && !isAbortError(caught)) {
          setSourceName(null);
        }
      }
    })();
    return () => controller.abort();
  }, [callApi, canListSources, resource]);

  async function verify() {
    if (!resource) {
      return;
    }
    setPending(true);
    try {
      const verified = parseVerification(
        await callApi({ path: resourceVerifyPath(resource.id), method: "POST" }),
      );
      const { outcome: nextOutcome, ...saved } = verified;
      setResource(saved);
      const outcomeKey = outcomeLabel(nextOutcome);
      toasts.success(`${text("outcomeLabel")}: ${outcomeKey ? text(outcomeKey) : nextOutcome}`);
    } catch (caught) {
      if (!isAbortError(caught)) {
        toasts.error(describeResourceError(asApiError(caught)));
      }
    } finally {
      setPending(false);
    }
  }

  async function changeStatus(active: boolean) {
    if (!resource) {
      return;
    }
    setPending(true);
    try {
      const saved = parseRegisteredResource(
        await callApi({
          path: resourceStatusPath(resource.id),
          method: "PATCH",
          body: { is_active: active },
        }),
      );
      setResource(saved);
      setConfirm(null);
      toasts.success(text(active ? "resourceActivatedNotice" : "resourceDeactivatedNotice"));
    } catch (caught) {
      if (!isAbortError(caught)) {
        toasts.error(describeResourceError(asApiError(caught)));
      }
    } finally {
      setPending(false);
    }
  }

  const validation = resource ? validationLabel(resource.validationStatus) : null;

  return (
    <section className="panel">
      <div className="toolbar">
        <button
          type="button"
          className="button secondary"
          onClick={() =>
            setParams((current) => {
              const next = new URLSearchParams(current);
              next.delete("resource");
              next.delete("column");
              return next;
            })
          }
        >
          {text("backToRegistered")}
        </button>
      </div>
      {error ? (
        <p className="alert" role="alert">
          {describeResourceError(error)}
        </p>
      ) : null}
      {loading ? <p role="status">{text("resourceLoading")}</p> : null}
      {resource ? (
        <>
          <article className="detail-card">
            <div>
              <p className="eyebrow">{text("resourceDetailTitle")}</p>
              <h2>{resource.objectName}</h2>
              <div className="status-row">
                <StatusBadge tone={resource.isActive ? "ok" : "muted"}>
                  {resource.isActive ? text("resourceActive") : text("resourceInactiveState")}
                </StatusBadge>
                <StatusBadge tone={validationTone(resource.validationStatus)}>
                  {validation ? text(validation) : resource.validationStatus}
                </StatusBadge>
              </div>
            </div>
            <dl className="detail-facts">
              <div>
                <dt>{text("schemaName")}</dt>
                <dd>{resource.schemaName}</dd>
              </div>
              <div>
                <dt>{text("objectType")}</dt>
                <dd>{typeLabel(resource.objectType)}</dd>
              </div>
              <div>
                <dt>{text("connectionLabel")}</dt>
                <dd>
                  {sourceName ?? text("unspecified")}
                  <span className="meta">
                    {text("connectionId")}: {resource.sourceId}
                  </span>
                </dd>
              </div>
              <div>
                <dt>{text("lastChecked")}</dt>
                <dd>{resource.lastCheckedAt ? formatTimestamp(resource.lastCheckedAt) : text("unspecified")}</dd>
              </div>
              <div>
                <dt>{text("lastVerified")}</dt>
                <dd>{resource.lastVerifiedAt ? formatTimestamp(resource.lastVerifiedAt) : text("unspecified")}</dd>
              </div>
            </dl>
          </article>
          <div className="action-bar">
            <IconButton label={text("verifyResource")} onClick={() => void verify()} disabled={pending}>
              <Plug aria-hidden="true" size={18} />
            </IconButton>
            {resource.isActive ? (
              <IconButton label={text("deactivateResource")} onClick={() => setConfirm("deactivate")} disabled={pending}>
                <PowerOff aria-hidden="true" size={18} />
              </IconButton>
            ) : (
              <IconButton label={text("activateResource")} onClick={() => setConfirm("activate")} disabled={pending}>
                <Power aria-hidden="true" size={18} />
              </IconButton>
            )}
            {canDiscover && resource.isActive ? (
              <IconLink label={text("queryRecords")} to={`/admin/registros?resource=${resource.id}`}>
                <TableProperties aria-hidden="true" size={18} />
              </IconLink>
            ) : null}
            <IconButton
              label={text("refresh")}
              onClick={() => {
                setLoading(true);
                setResource(null);
                setColumns(null);
                setReload((current) => current + 1);
              }}
            >
              <RefreshCw aria-hidden="true" size={18} />
            </IconButton>
          </div>
          {confirm ? (
            <ConfirmDialog
              title={text(confirm === "activate" ? "activateResourceTitle" : "deactivateResourceTitle")}
              description={text(confirm === "activate" ? "activateResourceBody" : "deactivateResourceBody")}
              confirmLabel={text(confirm === "activate" ? "activate" : "deactivate")}
              pending={pending}
              onCancel={() => setConfirm(null)}
              onConfirm={() => void changeStatus(confirm === "activate")}
            />
          ) : null}
          {!canDiscover ? (
            <p className="alert" role="alert">
              {text("columnsNeedDiscover")}
            </p>
          ) : null}
          {canDiscover && columnsError ? (
            <p className="alert" role="alert">
              {describeResourceError(columnsError)}
            </p>
          ) : null}
          {canDiscover && (columnsLoading || (columns === null && !columnsError)) ? (
            <p role="status">{text("columnsLoading")}</p>
          ) : null}
          {canDiscover && columns && resource ? (
            <ColumnBoard
              resource={resource}
              columns={columns}
              onResource={setResource}
              onColumns={setColumns}
            />
          ) : null}
        </>
      ) : null}
    </section>
  );
}

function typeLabel(objectType: string): string {
  const key = objectTypeLabel(objectType);
  return key ? text(key) : objectType;
}

function positiveId(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) {
    return null;
  }
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function readNotice(state: unknown): string | null {
  if (!isRecord(state) || typeof state.resourceNotice !== "string") {
    return null;
  }
  if (Object.prototype.hasOwnProperty.call(messages, state.resourceNotice)) {
    return text(state.resourceNotice as MessageKey);
  }
  return null;
}

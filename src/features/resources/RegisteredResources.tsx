import { Eye, Plug, Power, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { IconButton } from "../../components/IconButton.tsx";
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
  parseRegisteredPage,
  parseRegisteredResource,
  parseVerification,
  REGISTERED_PAGE_SIZE,
  registeredResourcePath,
  registeredResourcesPath,
  resourceColumnsPath,
  resourceStatusPath,
  resourceVerifyPath,
  validationLabel,
  type RegisteredPage,
  type RegisteredResource,
  type ResourceColumn,
} from "./catalog-api.ts";

export function RegisteredResources() {
  const { permissions } = useAuth();
  const canManage = hasAnyPermission(permissions, [PERMISSIONS.dataResourcesManage]);
  if (!canManage) {
    return (
      <p className="alert" role="alert">
        {text("managePermission")}
      </p>
    );
  }
  return <Catalog />;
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
                <th scope="col">{text("validationStatus")}</th>
                <th scope="col">{text("viewRegistered")}</th>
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
                      <span className={resource.isActive ? "badge active" : "badge"}>
                        {resource.isActive ? text("resourceActive") : text("resourceInactiveState")}
                      </span>{" "}
                      {status ? text(status) : resource.validationStatus}
                    </td>
                    <td>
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
  const [outcome, setOutcome] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(arrived);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState<"activate" | "deactivate" | null>(null);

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

  async function verify() {
    if (!resource) {
      return;
    }
    setPending(true);
    setActionError(null);
    setNotice(null);
    try {
      const verified = parseVerification(
        await callApi({ path: resourceVerifyPath(resource.id), method: "POST" }),
      );
      const { outcome: nextOutcome, ...saved } = verified;
      setResource(saved);
      setOutcome(nextOutcome);
    } catch (caught) {
      if (!isAbortError(caught)) {
        setActionError(asApiError(caught));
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
    setActionError(null);
    setNotice(null);
    setOutcome(null);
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
      setNotice(text(active ? "resourceActivatedNotice" : "resourceDeactivatedNotice"));
    } catch (caught) {
      if (!isAbortError(caught)) {
        setActionError(asApiError(caught));
      }
    } finally {
      setPending(false);
    }
  }

  const outcomeKey = outcome ? outcomeLabel(outcome) : null;
  const validation = resource ? validationLabel(resource.validationStatus) : null;

  return (
    <section className="panel">
      <div className="toolbar">
        <h2>{text("resourceDetailTitle")}</h2>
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
          <dl className="facts">
            <div>
              <dt>{text("connectionLabel")}</dt>
              <dd>{resource.sourceId}</dd>
            </div>
            <div>
              <dt>{text("schemaName")}</dt>
              <dd>{resource.schemaName}</dd>
            </div>
            <div>
              <dt>{text("name")}</dt>
              <dd>{resource.objectName}</dd>
            </div>
            <div>
              <dt>{text("objectType")}</dt>
              <dd>{typeLabel(resource.objectType)}</dd>
            </div>
            <div>
              <dt>{text("validationStatus")}</dt>
              <dd>{validation ? text(validation) : resource.validationStatus}</dd>
            </div>
            <div>
              <dt>{text("registrationStatus")}</dt>
              <dd>
                <span className={resource.isActive ? "badge active" : "badge"}>
                  {resource.isActive ? text("resourceActive") : text("resourceInactiveState")}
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
          <p className="hint">{text("verifyResourceHint")}</p>
          {notice ? (
            <p className="notice" role="status">
              {notice}
            </p>
          ) : null}
          {actionError ? (
            <p className="alert" role="alert">
              {describeResourceError(actionError)}
            </p>
          ) : null}
          {outcome ? (
            <p className="notice" role="status">
              {text("outcomeLabel")}: {outcomeKey ? text(outcomeKey) : outcome}
            </p>
          ) : null}
          <div className="actions">
            <IconButton label={text("verifyResource")} onClick={() => void verify()} disabled={pending}>
              <Plug aria-hidden="true" size={18} />
            </IconButton>
            <IconButton
              label={text("activateResource")}
              onClick={() => setConfirm("activate")}
              disabled={pending || resource.isActive}
            >
              <Power aria-hidden="true" size={18} />
            </IconButton>
            <IconButton
              label={text("deactivateResource")}
              onClick={() => setConfirm("deactivate")}
              disabled={pending || !resource.isActive}
            >
              <Power aria-hidden="true" size={18} />
            </IconButton>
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
              confirmLabel={text(confirm === "activate" ? "confirmActivate" : "confirmDeactivate")}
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

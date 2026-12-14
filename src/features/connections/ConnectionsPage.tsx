import { Eye, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { IconLink } from "../../components/IconButton.tsx";
import { useToasts } from "../../components/toast-context.ts";
import { text } from "../../i18n/messages.ts";
import { formatTimestamp, pageRange } from "../../i18n/format.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import {
  CONNECTIONS_PAGE_SIZE,
  dataSourcesPath,
  parseDataSourcePage,
  type DataSourcePage,
} from "./api.ts";

export function ConnectionsPage() {
  const { callApi } = useAuth();
  const location = useLocation();
  const toasts = useToasts();
  const [offset, setOffset] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [page, setPage] = useState<DataSourcePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(
    async (nextOffset: number, signal: AbortSignal) => {
      try {
        const payload = await callApi({ path: dataSourcesPath(nextOffset), signal });
        if (signal.aborted) {
          return;
        }
        setPage(parseDataSourcePage(payload));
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
    [callApi],
  );

  useEffect(() => {
    if (location.state === "deleted") {
      toasts.success(text("connectionDeleted"));
    }
  }, [location.state, toasts]);

  useEffect(() => {
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(offset, controller.signal);
    return () => controller.abort();
  }, [load, offset, reloadKey]);

  return (
    <section className="panel">
      <div className="toolbar">
        <div>
          <h1>{text("connectionsTitle")}</h1>
          <p>{text("connectionsIntro")}</p>
        </div>
        <Link to="/admin/conexiones/nueva" className="button">
          <Plus aria-hidden="true" size={18} />
          {text("registerConnection")}
        </Link>
      </div>
      {error ? (
        <div className="panel">
          <p className="alert" role="alert">
            {describeError(error)}
          </p>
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
        </div>
      ) : null}
      {loading ? <p role="status">{text("connectionsLoading")}</p> : null}
      {!loading && page && page.total === 0 ? <p className="pending">{text("connectionsEmpty")}</p> : null}
      {!loading && page && page.items.length > 0 ? (
        <>
          <div className="table-wrap">
            <table>
              <caption className="sr-only">{text("connectionsTitle")}</caption>
              <thead>
                <tr>
                  <th scope="col">{text("name")}</th>
                  <th scope="col">{text("destination")}</th>
                  <th scope="col">{text("databaseName")}</th>
                  <th scope="col">{text("username")}</th>
                  <th scope="col">{text("connectionStatus")}</th>
                  <th scope="col">{text("updatedAt")}</th>
                  <th scope="col">{text("connectionDetail")}</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((source) => (
                  <tr key={source.id}>
                    <th scope="row">{source.name}</th>
                    <td>
                      {source.host}:{source.port}
                    </td>
                    <td>{source.databaseName}</td>
                    <td>{source.username}</td>
                    <td>
                      <span className={source.isActive ? "badge active" : "badge"}>
                        {source.isActive ? text("statusActive") : text("statusInactive")}
                      </span>
                    </td>
                    <td>
                      <time dateTime={source.updatedAt}>{formatTimestamp(source.updatedAt)}</time>
                    </td>
                    <td>
                      <IconLink label={text("connectionDetail")} to={`/admin/conexiones/${source.id}`}>
                        <Eye aria-hidden="true" size={18} />
                      </IconLink>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="toolbar">
            <p>{pageRange(page.offset, page.limit, page.total)}</p>
            <div className="actions">
              <button
                type="button"
                className="button secondary"
                disabled={offset === 0}
                onClick={() => {
                  setLoading(true);
                  setOffset((current) => Math.max(0, current - CONNECTIONS_PAGE_SIZE));
                }}
              >
                {text("previousPage")}
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={offset + CONNECTIONS_PAGE_SIZE >= page.total}
                onClick={() => {
                  setLoading(true);
                  setOffset((current) => current + CONNECTIONS_PAGE_SIZE);
                }}
              >
                {text("nextPage")}
              </button>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

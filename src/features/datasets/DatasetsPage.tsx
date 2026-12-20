import { Eye, ListFilter, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { IconButton, IconLink } from "../../components/IconButton.tsx";
import { StatusBadge } from "../../components/StatusBadge.tsx";
import { pageRange } from "../../i18n/format.ts";
import { text } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import { datasetsPath, parseDatasetPage, type DatasetPage } from "./api.ts";

export function DatasetsPage() {
  const { callApi } = useAuth();
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [applied, setApplied] = useState({ status: "", query: "" });
  const [page, setPage] = useState<DatasetPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(
    async (nextOffset: number, filters: { status: string; query: string }, signal: AbortSignal) => {
      try {
        const payload = await callApi({
          path: datasetsPath(nextOffset, filters.status, filters.query),
          signal,
        });
        if (signal.aborted) {
          return;
        }
        setPage(parseDatasetPage(payload));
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
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(offset, applied, controller.signal);
    return () => controller.abort();
  }, [applied, load, offset]);

  return (
    <section className="panel">
      <div className="toolbar">
        <h1>{text("datasetsTitle")}</h1>
        <Link to="/admin/datasets/nuevo" className="button">
          <Plus aria-hidden="true" size={18} />
          {text("createDataset")}
        </Link>
      </div>
      <form
        className="filter-bar"
        onSubmit={(event) => {
          event.preventDefault();
          setOffset(0);
          setApplied({ status, query });
        }}
      >
        <label className="field" htmlFor="dataset-query">
          {text("datasetSearch")}
          <input
            id="dataset-query"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="field" htmlFor="dataset-status-filter">
          {text("datasetStatus")}
          <select
            id="dataset-status-filter"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">{text("datasetStatusAll")}</option>
            <option value="ACTIVE">{text("datasetActive")}</option>
            <option value="INACTIVE">{text("datasetInactive")}</option>
          </select>
        </label>
        <IconButton type="submit" label={text("applyFilters")}>
          <ListFilter aria-hidden="true" size={18} />
        </IconButton>
      </form>
      {error ? (
        <p className="alert" role="alert">
          {describeError(error)}
        </p>
      ) : null}
      {loading ? <p>{text("datasetsLoading")}</p> : null}
      {!loading && page && page.items.length === 0 ? <p>{text("datasetsEmpty")}</p> : null}
      {page && page.items.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{text("datasetCode")}</th>
                <th>{text("datasetName")}</th>
                <th>{text("datasetResource")}</th>
                <th>{text("datasetStatus")}</th>
                <th>{text("datasetVisibility")}</th>
                <th>{text("actionsColumn")}</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((dataset) => (
                <tr key={dataset.id}>
                  <th scope="row">{dataset.code}</th>
                  <td>{dataset.name}</td>
                  <td>
                    {dataset.resource.schemaName}.{dataset.resource.objectName}
                  </td>
                  <td>
                    <StatusBadge tone={dataset.status === "ACTIVE" ? "ok" : "muted"}>
                      {dataset.status === "ACTIVE" ? text("datasetActive") : text("datasetInactive")}
                    </StatusBadge>
                  </td>
                  <td>
                    {dataset.visibility === "PUBLIC"
                      ? text("datasetPublic")
                      : text("datasetPrivate")}
                  </td>
                  <td>
                    <IconLink label={text("openDataset")} to={`/admin/datasets/${dataset.id}`}>
                      <Eye aria-hidden="true" size={18} />
                    </IconLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {page && page.total > page.limit ? (
        <div className="toolbar">
          <p>{pageRange(page.offset, page.items.length, page.total)}</p>
          <div className="row-actions">
            <button
              type="button"
              className="button secondary"
              disabled={page.offset === 0}
              onClick={() => setOffset(Math.max(0, page.offset - page.limit))}
            >
              {text("previousPage")}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={page.offset + page.items.length >= page.total}
              onClick={() => setOffset(page.offset + page.limit)}
            >
              {text("nextPage")}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

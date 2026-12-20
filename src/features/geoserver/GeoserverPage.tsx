import { Eye, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { IconLink } from "../../components/IconButton.tsx";
import { pageRange } from "../../i18n/format.ts";
import { text } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeGeoserverError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import {
  GEOSERVER_PAGE_SIZE,
  geoserverPath,
  parseGeoserverPage,
  type GeoserverPage as GeoserverPageData,
} from "./api.ts";

export function GeoserverPage() {
  const { callApi } = useAuth();
  const [offset, setOffset] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [page, setPage] = useState<GeoserverPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(
    async (nextOffset: number, signal: AbortSignal) => {
      try {
        const payload = await callApi({ path: geoserverPath(nextOffset), signal });
        if (signal.aborted) {
          return;
        }
        setPage(parseGeoserverPage(payload));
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
    void load(offset, controller.signal);
    return () => controller.abort();
  }, [load, offset, reloadKey]);

  return (
    <section className="panel">
      <div className="toolbar">
        <h1>{text("geoserverTitle")}</h1>
        <Link to="/admin/geoserver/nueva" className="button">
          <Plus aria-hidden="true" size={18} />
          {text("registerGeoserver")}
        </Link>
      </div>
      {error ? (
        <div className="panel">
          <p className="alert" role="alert">
            {describeGeoserverError(error)}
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
      {loading ? <p role="status">{text("geoserverLoading")}</p> : null}
      {!loading && page && page.total === 0 ? <p className="pending">{text("geoserverEmpty")}</p> : null}
      {!loading && page && page.items.length > 0 ? (
        <>
          <div className="table-wrap">
            <table>
              <caption className="sr-only">{text("geoserverTitle")}</caption>
              <thead>
                <tr>
                  <th scope="col">{text("name")}</th>
                  <th scope="col">{text("geoserverUrl")}</th>
                  <th scope="col">{text("username")}</th>
                  <th scope="col">{text("connectionStatus")}</th>
                  <th scope="col">{text("availability")}</th>
                  <th scope="col">{text("connectionDetail")}</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((instance) => (
                  <tr key={instance.id}>
                    <th scope="row">{instance.name}</th>
                    <td>{instance.baseUrl}</td>
                    <td>{instance.username ?? text("usernameMissing")}</td>
                    <td>
                      <span className={instance.isActive ? "badge active" : "badge"}>
                        {instance.isActive ? text("statusActive") : text("statusInactive")}
                      </span>
                    </td>
                    <td>{labelAvailability(instance.availabilityStatus)}</td>
                    <td>
                      <IconLink
                        label={text("connectionDetail")}
                        to={`/admin/geoserver/${instance.id}`}
                      >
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
                  setOffset((current) => Math.max(0, current - GEOSERVER_PAGE_SIZE));
                }}
              >
                {text("previousPage")}
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={offset + GEOSERVER_PAGE_SIZE >= page.total}
                onClick={() => {
                  setLoading(true);
                  setOffset((current) => current + GEOSERVER_PAGE_SIZE);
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

function labelAvailability(status: string): string {
  if (status === "AVAILABLE") {
    return text("availabilityAvailable");
  }
  if (status === "UNAVAILABLE") {
    return text("availabilityUnavailable");
  }
  return text("availabilityUnknown");
}

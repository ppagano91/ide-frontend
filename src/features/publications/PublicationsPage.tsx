import { Eye, ListFilter, Map as MapIcon, RefreshCw, Trash2, Unlink } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { IconButton, IconLink } from "../../components/IconButton.tsx";
import { StatusBadge } from "../../components/StatusBadge.tsx";
import { useToasts } from "../../components/toast-context.ts";
import { pageRange } from "../../i18n/format.ts";
import { text } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describePublicationError } from "../auth/error-text.ts";
import { hasAnyPermission, PERMISSIONS } from "../auth/permissions.ts";
import { useAuth } from "../auth/auth-state.ts";
import {
  geoserverPath,
  parseGeoserverPage,
  type GeoserverInstance,
} from "../geoserver/api.ts";
import {
  parsePublication,
  parsePublicationList,
  parseServices,
  publicationListPath,
  publicationPath,
  publicationServicesPath,
  publicationUnpublishPath,
  publicationVerifyPath,
  type Publication,
  type PublicationPage,
  type PublicationServices,
} from "./api.ts";
import { OgcServiceList } from "./OgcServices.tsx";

type Filters = { query: string; status: string; geoserverId: string };
type PendingAction = { publication: Publication; kind: "unlink" | "unpublish" } | null;

export function PublicationsPage() {
  const { callApi, permissions } = useAuth();
  const toasts = useToasts();
  const canReadInstances = hasAnyPermission(permissions, [PERMISSIONS.geoserverManage]);
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [geoserverId, setGeoserverId] = useState("");
  const [applied, setApplied] = useState<Filters>({ query: "", status: "", geoserverId: "" });
  const [page, setPage] = useState<PublicationPage | null>(null);
  const [instances, setInstances] = useState<GeoserverInstance[]>([]);
  const [services, setServices] = useState<Record<number, PublicationServices>>({});
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [action, setAction] = useState<PendingAction>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(
    async (nextOffset: number, filters: Filters, signal: AbortSignal) => {
      try {
        const payload = await callApi({
          path: publicationListPath(
            nextOffset,
            filters.query,
            filters.status,
            filters.geoserverId,
          ),
          signal,
        });
        if (signal.aborted) {
          return;
        }
        setPage(parsePublicationList(payload));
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

  useEffect(() => {
    if (!canReadInstances) {
      return;
    }
    const controller = new AbortController();
    void callApi({ path: geoserverPath(0, 100), signal: controller.signal })
      .then((payload) => {
        if (!controller.signal.aborted) {
          setInstances(parseGeoserverPage(payload).items);
        }
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind !== "unauthorized") {
          setError(apiError);
        }
      });
    return () => controller.abort();
  }, [callApi, canReadInstances]);

  async function verify(publication: Publication) {
    setPending(true);
    try {
      parsePublication(
        await callApi({ path: publicationVerifyPath(publication.id), method: "POST" }),
      );
      toasts.success(text("publicationVerified"));
      await load(offset, applied, new AbortController().signal);
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describePublicationError(apiError));
      }
      await load(offset, applied, new AbortController().signal);
    } finally {
      setPending(false);
    }
  }

  async function showServices(publication: Publication) {
    setPending(true);
    try {
      const next = parseServices(await callApi({ path: publicationServicesPath(publication.id) }));
      setServices((current) => ({ ...current, [publication.id]: next }));
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describePublicationError(apiError));
      }
    } finally {
      setPending(false);
    }
  }

  async function confirmAction() {
    if (!action) {
      return;
    }
    setPending(true);
    try {
      if (action.kind === "unlink") {
        await callApi({ path: publicationPath(action.publication.id), method: "DELETE" });
        toasts.success(text("publicationUnlinked"));
      } else {
        await callApi({
          path: publicationUnpublishPath(action.publication.id),
          method: "POST",
        });
        toasts.success(text("publicationUnpublished"));
      }
      setAction(null);
      await load(offset, applied, new AbortController().signal);
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describePublicationError(apiError));
      }
      setAction(null);
      await load(offset, applied, new AbortController().signal);
    } finally {
      setPending(false);
    }
  }

  const instanceOptions =
    instances.length > 0
      ? instances.map((instance) => ({ id: instance.id, name: instance.name }))
      : uniqueInstances(page?.items ?? []);

  return (
    <section className="panel">
      <div className="toolbar">
        <h1>{text("publicationsTitle")}</h1>
      </div>
      <form
        className="filter-bar"
        onSubmit={(event) => {
          event.preventDefault();
          setOffset(0);
          setApplied({ query, status, geoserverId });
        }}
      >
        <label className="field" htmlFor="publication-query">
          {text("publicationSearch")}
          <input
            id="publication-query"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="field" htmlFor="publication-status-filter">
          {text("datasetStatus")}
          <select
            id="publication-status-filter"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">{text("publicationStatusAll")}</option>
            <option value="VALID">{text("publicationValid")}</option>
            <option value="NOT_FOUND">{text("publicationMissingLayer")}</option>
            <option value="ERROR">{text("publicationError")}</option>
            <option value="PENDING">{text("publicationPending")}</option>
          </select>
        </label>
        <label className="field" htmlFor="publication-instance-filter">
          {text("publicationInstance")}
          <select
            id="publication-instance-filter"
            value={geoserverId}
            onChange={(event) => setGeoserverId(event.target.value)}
          >
            <option value="">{text("publicationInstanceAll")}</option>
            {instanceOptions.map((instance) => (
              <option key={instance.id} value={String(instance.id)}>
                {instance.name}
              </option>
            ))}
          </select>
        </label>
        <IconButton type="submit" label={text("applyFilters")}>
          <ListFilter aria-hidden="true" size={18} />
        </IconButton>
      </form>
      {error ? (
        <p className="alert" role="alert">
          {describePublicationError(error)}
        </p>
      ) : null}
      {loading ? <p>{text("publicationsLoading")}</p> : null}
      {!loading && page && page.items.length === 0 ? <p>{text("publicationsEmpty")}</p> : null}
      {page && page.items.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{text("datasetCode")}</th>
                <th>{text("publicationLayer")}</th>
                <th>{text("publicationInstance")}</th>
                <th>{text("publicationOrigin")}</th>
                <th>{text("datasetStatus")}</th>
                <th>{text("actionsColumn")}</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((publication) => (
                <tr key={publication.id}>
                  <th scope="row">{publication.datasetCode ?? publication.datasetId}</th>
                  <td>
                    {publication.workspaceName}:{publication.layerName}
                  </td>
                  <td>{publication.geoserverName ?? publication.geoserverId}</td>
                  <td>
                    {publication.layerManaged ? text("publicationCreated") : text("publicationLinked")}
                  </td>
                  <td>
                    <StatusBadge tone={statusTone(publication.validationStatus)}>
                      {statusLabel(publication.validationStatus)}
                    </StatusBadge>
                  </td>
                  <td>
                    <div className="row-actions">
                      <IconLink
                        label={text("openDataset")}
                        to={`/admin/datasets/${publication.datasetId}`}
                      >
                        <Eye aria-hidden="true" size={18} />
                      </IconLink>
                      <IconButton
                        label={text("verifyPublication")}
                        disabled={pending}
                        onClick={() => void verify(publication)}
                      >
                        <RefreshCw aria-hidden="true" size={18} />
                      </IconButton>
                      {publication.validationStatus === "VALID" ? (
                        <IconButton
                          label={text("publicationGeoservices")}
                          disabled={pending}
                          onClick={() => void showServices(publication)}
                        >
                          <MapIcon aria-hidden="true" size={18} />
                        </IconButton>
                      ) : null}
                      {publication.layerManaged ? (
                        <IconButton
                          label={text("unpublishLayer")}
                          disabled={pending}
                          onClick={() => setAction({ publication, kind: "unpublish" })}
                        >
                          <Trash2 aria-hidden="true" size={18} />
                        </IconButton>
                      ) : (
                        <IconButton
                          label={text("unlinkLayer")}
                          disabled={pending}
                          onClick={() => setAction({ publication, kind: "unlink" })}
                        >
                          <Unlink aria-hidden="true" size={18} />
                        </IconButton>
                      )}
                    </div>
                    {services[publication.id] ? (
                      <OgcServiceList
                        items={services[publication.id].items}
                        onCopied={() => toasts.success(text("urlCopied"))}
                        onCopyFailed={() => toasts.error(text("urlCopyFailed"))}
                      />
                    ) : null}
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
      {action ? (
        <ConfirmDialog
          title={action.kind === "unlink" ? text("unlinkLayerTitle") : text("unpublishLayerTitle")}
          description={
            action.kind === "unlink" ? text("unlinkLayerBody") : text("unpublishLayerBody")
          }
          confirmLabel={action.kind === "unlink" ? text("unlinkLayer") : text("unpublishLayer")}
          pending={pending}
          danger
          onCancel={() => setAction(null)}
          onConfirm={() => void confirmAction()}
        />
      ) : null}
    </section>
  );
}

function uniqueInstances(items: Publication[]): { id: number; name: string }[] {
  const seen = new Map<number, string>();
  for (const item of items) {
    if (!seen.has(item.geoserverId)) {
      seen.set(item.geoserverId, item.geoserverName ?? String(item.geoserverId));
    }
  }
  return [...seen.entries()].map(([id, name]) => ({ id, name }));
}

function statusTone(status: string): "ok" | "danger" | "muted" {
  if (status === "VALID") {
    return "ok";
  }
  if (status === "ERROR" || status === "NOT_FOUND") {
    return "danger";
  }
  return "muted";
}

function statusLabel(status: string): string {
  if (status === "VALID") {
    return text("publicationValid");
  }
  if (status === "ERROR") {
    return text("publicationError");
  }
  if (status === "NOT_FOUND") {
    return text("publicationMissingLayer");
  }
  return text("publicationPending");
}

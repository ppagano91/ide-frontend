import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router";
import { BackLink } from "../../components/BackLink.tsx";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { StatusBadge } from "../../components/StatusBadge.tsx";
import { useToasts } from "../../components/toast-context.ts";
import { formatTimestamp } from "../../i18n/format.ts";
import { text } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeDatasetError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import { datasetPath, parseDataset, type Dataset } from "./api.ts";
import { PublicationPanel } from "../publications/PublicationPanel.tsx";
import { DatasetForm, type DatasetDraft } from "./DatasetForm.tsx";

export function DatasetDetailPage() {
  const { datasetId } = useParams();
  const id = Number(datasetId);
  const { callApi } = useAuth();
  const toasts = useToasts();
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState<"status" | "visibility" | null>(null);

  const load = useCallback(
    async (signal: AbortSignal) => {
      if (!Number.isInteger(id) || id < 1) {
        return;
      }
      try {
        const payload = await callApi({ path: datasetPath(id), signal });
        if (!signal.aborted) {
          setDataset(parseDataset(payload));
          setError(null);
        }
      } catch (caught) {
        if (signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind !== "unauthorized") {
          setError(apiError);
        }
      }
    },
    [callApi, id],
  );

  useEffect(() => {
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function save(draft: DatasetDraft) {
    if (!dataset) {
      return;
    }
    setPending(true);
    try {
      const saved = parseDataset(
        await callApi({
          path: datasetPath(dataset.id),
          method: "PATCH",
          body: {
            resource_id: Number(draft.resourceId),
            code: draft.code,
            name: draft.name,
            description: draft.description.trim() === "" ? null : draft.description,
          },
        }),
      );
      setDataset(saved);
      toasts.success(text("datasetSaved"));
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describeDatasetError(apiError));
      }
    } finally {
      setPending(false);
    }
  }

  async function applyStatus() {
    if (!dataset || confirm === null) {
      return;
    }
    setPending(true);
    const body =
      confirm === "status"
        ? { status: dataset.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" }
        : { visibility: dataset.visibility === "PUBLIC" ? "PRIVATE" : "PUBLIC" };
    try {
      const saved = parseDataset(
        await callApi({
          path: `${datasetPath(dataset.id)}/status`,
          method: "PATCH",
          body,
        }),
      );
      setDataset(saved);
      setConfirm(null);
      toasts.success(text("datasetSaved"));
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describeDatasetError(apiError));
      }
    } finally {
      setPending(false);
    }
  }

  if (!Number.isInteger(id) || id < 1) {
    return <p className="alert">{text("datasetMissing")}</p>;
  }

  return (
    <section className="panel dataset-detail">
      <div className="toolbar">
        <div className="row-actions">
          <BackLink to="/admin/datasets" />
          <h1>{dataset ? dataset.name : text("datasetsTitle")}</h1>
        </div>
      </div>
      {error ? (
        <p className="alert" role="alert">
          {describeDatasetError(error)}
        </p>
      ) : null}
      {dataset ? (
        <div className="dataset-detail-body">
          <div className="dataset-detail-main">
            <dl className="detail-facts">
              <div>
                <dt>{text("datasetCode")}</dt>
                <dd>{dataset.code}</dd>
              </div>
              <div>
                <dt>{text("datasetStatus")}</dt>
                <dd>
                  <StatusBadge tone={dataset.status === "ACTIVE" ? "ok" : "muted"}>
                    {dataset.status === "ACTIVE" ? text("datasetActive") : text("datasetInactive")}
                  </StatusBadge>
                </dd>
              </div>
              <div>
                <dt>{text("datasetVisibility")}</dt>
                <dd>
                  {dataset.visibility === "PUBLIC" ? text("datasetPublic") : text("datasetPrivate")}
                </dd>
              </div>
              <div>
                <dt>{text("datasetUpdated")}</dt>
                <dd>
                  <time dateTime={dataset.updatedAt}>{formatTimestamp(dataset.updatedAt)}</time>
                </dd>
              </div>
            </dl>
            <section>
              <h2>{text("datasetResource")}</h2>
              <p>
                {dataset.resource.schemaName}.{dataset.resource.objectName}
              </p>
              {!dataset.resource.isActive ? (
                <p className="hint">{text("datasetResourceInactive")}</p>
              ) : null}
              {!dataset.resource.sourceIsActive ? (
                <p className="hint">{text("datasetSourceInactive")}</p>
              ) : null}
            </section>
            <div className="row-actions">
              <button type="button" className="button secondary" onClick={() => setConfirm("status")}>
                {dataset.status === "ACTIVE" ? text("deactivateDataset") : text("activateDataset")}
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => setConfirm("visibility")}
              >
                {dataset.visibility === "PUBLIC" ? text("makeDatasetPrivate") : text("makeDatasetPublic")}
              </button>
            </div>
            <DatasetForm
              key={dataset.updatedAt}
              dataset={dataset}
              pending={pending}
              submitLabel={text("save")}
              compactSubmit
              onSubmit={(draft) => void save(draft)}
            />
          </div>
          <PublicationPanel dataset={dataset} />
        </div>
      ) : null}
      {confirm && dataset ? (
        <ConfirmDialog
          title={
            confirm === "status"
              ? text(dataset.status === "ACTIVE" ? "datasetDeactivateTitle" : "datasetActivateTitle")
              : text(dataset.visibility === "PUBLIC" ? "datasetPrivateTitle" : "datasetPublicTitle")
          }
          description={
            confirm === "status"
              ? text(dataset.status === "ACTIVE" ? "datasetDeactivateBody" : "datasetActivateBody")
              : text(dataset.visibility === "PUBLIC" ? "datasetPrivateBody" : "datasetPublicBody")
          }
          confirmLabel={
            confirm === "status"
              ? text(dataset.status === "ACTIVE" ? "deactivateDataset" : "activateDataset")
              : text(dataset.visibility === "PUBLIC" ? "makeDatasetPrivate" : "makeDatasetPublic")
          }
          pending={pending}
          onCancel={() => setConfirm(null)}
          onConfirm={() => void applyStatus()}
        />
      ) : null}
    </section>
  );
}

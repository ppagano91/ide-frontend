import { Copy, ExternalLink, RefreshCw, Upload } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { IconAnchor, IconButton } from "../../components/IconButton.tsx";
import { StatusBadge } from "../../components/StatusBadge.tsx";
import { useToasts } from "../../components/toast-context.ts";
import { text } from "../../i18n/messages.ts";
import { asApiError, isAbortError } from "../../services/api/errors.ts";
import { describePublicationError } from "../auth/error-text.ts";
import { hasAnyPermission, PERMISSIONS } from "../auth/permissions.ts";
import { useAuth } from "../auth/auth-state.ts";
import type { Dataset } from "../datasets/api.ts";
import {
  parsePublication,
  parsePublicationPage,
  parseServices,
  parseTargets,
  parseWorkspaces,
  publicationServicesPath,
  publicationTargetsPath,
  publicationVerifyPath,
  publicationWorkspacesPath,
  publicationsPath,
  type Publication,
  type PublicationDraft,
  type PublicationServices,
  type PublicationTarget,
} from "./api.ts";

const emptyDraft = (dataset: Dataset): PublicationDraft => ({
  geoserverId: "",
  workspaceName: "",
  datastoreName: `ds_${dataset.resource.sourceId}`,
  layerName: dataset.code,
  datastoreHost: "",
  datastorePort: "5432",
  datastoreDatabase: "",
  datastoreSchema: dataset.resource.schemaName,
  datastoreUsername: "",
  datastorePassword: "",
});

export function PublicationPanel({ dataset }: { dataset: Dataset }) {
  const { callApi, permissions } = useAuth();
  const toasts = useToasts();
  const canPublish = hasAnyPermission(permissions, [PERMISSIONS.publicationsManage]);
  const [publication, setPublication] = useState<Publication | null>(null);
  const [services, setServices] = useState<PublicationServices | null>(null);
  const [targets, setTargets] = useState<PublicationTarget[]>([]);
  const [workspaces, setWorkspaces] = useState<string[]>([]);
  const [draft, setDraft] = useState<PublicationDraft>(() => emptyDraft(dataset));
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const eligible =
    dataset.status === "ACTIVE" &&
    dataset.visibility === "PUBLIC" &&
    dataset.resource.isActive &&
    dataset.resource.sourceIsActive;

  const load = useCallback(
    async (signal: AbortSignal) => {
      if (!canPublish) {
        return;
      }
      try {
        const rows = parsePublicationPage(
          await callApi({ path: publicationsPath(dataset.id), signal }),
        );
        if (signal.aborted) {
          return;
        }
        const current = rows[0] ?? null;
        setPublication(current);
        setError(null);
        if (current?.validationStatus === "VALID") {
          const next = parseServices(
            await callApi({ path: publicationServicesPath(current.id), signal }),
          );
          if (!signal.aborted) {
            setServices(next);
          }
        } else {
          setServices(null);
        }
      } catch (caught) {
        if (signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind !== "unauthorized") {
          setError(describePublicationError(apiError));
        }
      }
    },
    [callApi, canPublish, dataset.id],
  );

  useEffect(() => {
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function openForm() {
    setPending(true);
    try {
      const nextTargets = parseTargets(await callApi({ path: publicationTargetsPath() }));
      setTargets(nextTargets);
      setDraft(emptyDraft(dataset));
      setWorkspaces([]);
      setOpen(true);
      setError(null);
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describePublicationError(apiError));
      }
    } finally {
      setPending(false);
    }
  }

  async function chooseInstance(instanceId: string) {
    setDraft((current) => ({ ...current, geoserverId: instanceId, workspaceName: "" }));
    setWorkspaces([]);
    if (instanceId === "") {
      return;
    }
    try {
      setWorkspaces(
        parseWorkspaces(await callApi({ path: publicationWorkspacesPath(Number(instanceId)) })),
      );
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describePublicationError(apiError));
      }
    }
  }

  function update(field: keyof PublicationDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function requestPublish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formReady(draft)) {
      setError(text("publicationRequired"));
      return;
    }
    setError(null);
    setConfirm(true);
  }

  async function publish() {
    setPending(true);
    try {
      const saved = parsePublication(
        await callApi({
          path: "/api/v1/publications",
          method: "POST",
          body: {
            dataset_id: dataset.id,
            geoserver_id: Number(draft.geoserverId),
            workspace_name: draft.workspaceName,
            datastore_name: draft.datastoreName.trim(),
            layer_name: draft.layerName.trim(),
            datastore_host: draft.datastoreHost.trim(),
            datastore_port: Number(draft.datastorePort),
            datastore_database: draft.datastoreDatabase.trim(),
            datastore_schema: draft.datastoreSchema.trim(),
            datastore_username: draft.datastoreUsername.trim(),
            datastore_password: draft.datastorePassword,
          },
        }),
      );
      setPublication(saved);
      setConfirm(false);
      setOpen(false);
      setDraft(emptyDraft(dataset));
      toasts.success(text("publicationPublished"));
      if (saved.validationStatus === "VALID") {
        setServices(parseServices(await callApi({ path: publicationServicesPath(saved.id) })));
      }
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describePublicationError(apiError));
      }
      setConfirm(false);
      void load(new AbortController().signal);
    } finally {
      setPending(false);
    }
  }

  async function verify() {
    if (!publication) {
      return;
    }
    setPending(true);
    try {
      const saved = parsePublication(
        await callApi({ path: publicationVerifyPath(publication.id), method: "POST" }),
      );
      setPublication(saved);
      toasts.success(text("publicationVerified"));
      if (saved.validationStatus === "VALID") {
        setServices(parseServices(await callApi({ path: publicationServicesPath(saved.id) })));
      }
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describePublicationError(apiError));
      }
    } finally {
      setPending(false);
    }
  }

  if (!canPublish) {
    return null;
  }

  const published = publication?.validationStatus === "VALID";

  return (
    <section>
      <div className="toolbar">
        <h2>{text("publicationTitle")}</h2>
        <div className="row-actions">
          {publication ? (
            <IconButton label={text("verifyPublication")} disabled={pending} onClick={() => void verify()}>
              <RefreshCw aria-hidden="true" />
            </IconButton>
          ) : null}
          {eligible && !published && !open ? (
            <IconButton label={text("publishDataset")} disabled={pending} onClick={() => void openForm()}>
              <Upload aria-hidden="true" />
            </IconButton>
          ) : null}
        </div>
      </div>
      {!eligible ? <p className="hint">{text("publicationEligible")}</p> : null}
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      {publication ? (
        <dl className="detail-facts">
          <div>
            <dt>{text("datasetStatus")}</dt>
            <dd>
              <StatusBadge
                tone={published ? "ok" : publication.validationStatus === "ERROR" ? "danger" : "muted"}
              >
                {statusLabel(publication.validationStatus)}
              </StatusBadge>
            </dd>
          </div>
          <div>
            <dt>{text("publicationLayer")}</dt>
            <dd>
              {publication.workspaceName}:{publication.layerName}
            </dd>
          </div>
          {publication.nativeSrid ? (
            <div>
              <dt>{text("sridLabel")}</dt>
              <dd>{publication.nativeSrid}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {services ? (
        <div className="service-list">
          <ServiceRow
            name={text("publicationWms")}
            url={services.wmsUrl}
            available={services.wmsAvailable}
            copyLabel={text("copyWms")}
            openLabel={text("openWms")}
            onCopied={() => toasts.success(text("urlCopied"))}
            onCopyFailed={() => toasts.error(text("urlCopyFailed"))}
          />
          <ServiceRow
            name={text("publicationWfs")}
            url={services.wfsUrl}
            available={services.wfsAvailable}
            copyLabel={text("copyWfs")}
            openLabel={text("openWfs")}
            onCopied={() => toasts.success(text("urlCopied"))}
            onCopyFailed={() => toasts.error(text("urlCopyFailed"))}
          />
        </div>
      ) : null}
      {open ? (
        <form className="form" onSubmit={requestPublish} noValidate>
          <label className="field" htmlFor="publication-instance">
            <span>{text("publicationInstance")}</span>
            <select
              id="publication-instance"
              value={draft.geoserverId}
              disabled={pending}
              onChange={(event) => void chooseInstance(event.target.value)}
            >
              <option value="">{text("publicationChoose")}</option>
              {targets.map((target) => (
                <option key={target.id} value={String(target.id)}>
                  {target.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field" htmlFor="publication-workspace">
            <span>{text("publicationWorkspace")}</span>
            <select
              id="publication-workspace"
              value={draft.workspaceName}
              disabled={pending || draft.geoserverId === ""}
              onChange={(event) => update("workspaceName", event.target.value)}
            >
              <option value="">{text("publicationChoose")}</option>
              {workspaces.map((workspace) => (
                <option key={workspace} value={workspace}>
                  {workspace}
                </option>
              ))}
            </select>
          </label>
          <label className="field" htmlFor="publication-datastore">
            <span>{text("publicationDatastore")}</span>
            <input
              id="publication-datastore"
              value={draft.datastoreName}
              disabled={pending}
              onChange={(event) => update("datastoreName", event.target.value)}
            />
          </label>
          <label className="field" htmlFor="publication-layer">
            <span>{text("publicationLayer")}</span>
            <input
              id="publication-layer"
              value={draft.layerName}
              disabled={pending}
              onChange={(event) => update("layerName", event.target.value)}
            />
          </label>
          <label className="field" htmlFor="publication-host">
            <span>{text("publicationHost")}</span>
            <input
              id="publication-host"
              value={draft.datastoreHost}
              disabled={pending}
              onChange={(event) => update("datastoreHost", event.target.value)}
            />
          </label>
          <label className="field" htmlFor="publication-port">
            <span>{text("publicationPort")}</span>
            <input
              id="publication-port"
              value={draft.datastorePort}
              disabled={pending}
              onChange={(event) => update("datastorePort", event.target.value)}
            />
          </label>
          <label className="field" htmlFor="publication-database">
            <span>{text("publicationDatabase")}</span>
            <input
              id="publication-database"
              value={draft.datastoreDatabase}
              disabled={pending}
              onChange={(event) => update("datastoreDatabase", event.target.value)}
            />
          </label>
          <label className="field" htmlFor="publication-schema">
            <span>{text("publicationSchema")}</span>
            <input
              id="publication-schema"
              value={draft.datastoreSchema}
              disabled={pending}
              onChange={(event) => update("datastoreSchema", event.target.value)}
            />
          </label>
          <label className="field" htmlFor="publication-user">
            <span>{text("publicationUser")}</span>
            <input
              id="publication-user"
              value={draft.datastoreUsername}
              disabled={pending}
              onChange={(event) => update("datastoreUsername", event.target.value)}
            />
          </label>
          <label className="field" htmlFor="publication-password">
            <span>{text("publicationPassword")}</span>
            <input
              id="publication-password"
              type="password"
              autoComplete="new-password"
              value={draft.datastorePassword}
              disabled={pending}
              onChange={(event) => update("datastorePassword", event.target.value)}
            />
          </label>
          <div className="row-actions">
            <button type="submit" className="button" disabled={pending}>
              {text("publishDataset")}
            </button>
            <button type="button" className="button secondary" disabled={pending} onClick={() => setOpen(false)}>
              {text("cancel")}
            </button>
          </div>
        </form>
      ) : null}
      {confirm ? (
        <ConfirmDialog
          title={text("publicationConfirmTitle")}
          description={text("publicationConfirmBody")}
          confirmLabel={text("publishDataset")}
          pending={pending}
          onCancel={() => setConfirm(false)}
          onConfirm={() => void publish()}
        />
      ) : null}
    </section>
  );
}

function ServiceRow({
  name,
  url,
  available,
  copyLabel,
  openLabel,
  onCopied,
  onCopyFailed,
}: {
  name: string;
  url: string;
  available: boolean;
  copyLabel: string;
  openLabel: string;
  onCopied: () => void;
  onCopyFailed: () => void;
}) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      onCopied();
    } catch {
      onCopyFailed();
    }
  }

  return (
    <div className="service-row">
      <span>{name}</span>
      {available ? null : <span className="hint">{text("publicationUnchecked")}</span>}
      <div className="row-actions">
        <IconButton label={copyLabel} onClick={() => void copy()}>
          <Copy aria-hidden="true" />
        </IconButton>
        <IconAnchor label={openLabel} href={url}>
          <ExternalLink aria-hidden="true" />
        </IconAnchor>
      </div>
    </div>
  );
}

function formReady(draft: PublicationDraft): boolean {
  return (
    draft.geoserverId !== "" &&
    draft.workspaceName !== "" &&
    draft.datastoreName.trim() !== "" &&
    draft.layerName.trim() !== "" &&
    draft.datastoreHost.trim() !== "" &&
    draft.datastorePort.trim() !== "" &&
    draft.datastoreDatabase.trim() !== "" &&
    draft.datastoreSchema.trim() !== "" &&
    draft.datastoreUsername.trim() !== "" &&
    draft.datastorePassword !== ""
  );
}

function statusLabel(status: string): string {
  if (status === "VALID") {
    return text("publicationValid");
  }
  if (status === "ERROR") {
    return text("publicationError");
  }
  return text("publicationPending");
}

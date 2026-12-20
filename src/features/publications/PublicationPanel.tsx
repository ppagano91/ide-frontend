import { Copy, ExternalLink, Link2, RefreshCw, Upload } from "lucide-react";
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
  parseInspection,
  parseLayers,
  parsePublication,
  parsePublicationPage,
  parseServices,
  parseTargets,
  parseWorkspaces,
  publicationLayerInspectPath,
  publicationLayersPath,
  publicationLinkPath,
  publicationServicesPath,
  publicationTargetsPath,
  publicationVerifyPath,
  publicationWorkspacesPath,
  publicationsPath,
  type ExistingLayer,
  type LayerInspection,
  type Publication,
  type PublicationDraft,
  type PublicationServices,
  type PublicationTarget,
} from "./api.ts";

type PanelMode = "publish" | "link" | null;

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
  const [layers, setLayers] = useState<ExistingLayer[]>([]);
  const [inspection, setInspection] = useState<LayerInspection | null>(null);
  const [draft, setDraft] = useState<PublicationDraft>(() => emptyDraft(dataset));
  const [mode, setMode] = useState<PanelMode>(null);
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

  async function openForm(nextMode: Exclude<PanelMode, null>) {
    setPending(true);
    try {
      const nextTargets = parseTargets(await callApi({ path: publicationTargetsPath() }));
      setTargets(nextTargets);
      setDraft(emptyDraft(dataset));
      setWorkspaces([]);
      setLayers([]);
      setInspection(null);
      setMode(nextMode);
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
    setLayers([]);
    setInspection(null);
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

  async function chooseWorkspace(workspaceName: string) {
    setLayers([]);
    setInspection(null);
    if (mode !== "link") {
      setDraft((current) => ({ ...current, workspaceName }));
      return;
    }
    setDraft((current) => ({ ...current, workspaceName, datastoreName: "", layerName: "" }));
    if (draft.geoserverId === "" || workspaceName === "") {
      return;
    }
    try {
      setLayers(
        parseLayers(
          await callApi({
            path: publicationLayersPath(Number(draft.geoserverId), workspaceName),
          }),
        ),
      );
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        toasts.error(describePublicationError(apiError));
      }
    }
  }

  async function chooseLayer(value: string) {
    const selected = layers.find((item) => layerKey(item) === value) ?? null;
    setInspection(null);
    if (!selected) {
      setDraft((current) => ({ ...current, datastoreName: "", layerName: "" }));
      return;
    }
    setDraft((current) => ({
      ...current,
      datastoreName: selected.datastoreName,
      layerName: selected.layerName,
    }));
    try {
      setInspection(
        parseInspection(
          await callApi({
            path: publicationLayerInspectPath(
              Number(draft.geoserverId),
              selected.workspaceName,
              selected.datastoreName,
              selected.layerName,
              dataset.id,
            ),
          }),
        ),
      );
      setError(null);
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind !== "unauthorized") {
        setError(describePublicationError(apiError));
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

  function requestLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!inspection) {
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
      await afterSave(saved, text("publicationPublished"));
    } catch (caught) {
      handleSaveError(caught);
    } finally {
      setPending(false);
    }
  }

  async function link() {
    if (!inspection) {
      return;
    }
    setPending(true);
    try {
      const saved = parsePublication(
        await callApi({
          path: publicationLinkPath(),
          method: "POST",
          body: {
            dataset_id: dataset.id,
            geoserver_id: Number(draft.geoserverId),
            workspace_name: inspection.workspaceName,
            datastore_name: inspection.datastoreName,
            layer_name: inspection.layerName,
          },
        }),
      );
      await afterSave(saved, text("publicationLinkedNotice"));
    } catch (caught) {
      handleSaveError(caught);
    } finally {
      setPending(false);
    }
  }

  async function afterSave(saved: Publication, notice: string) {
    setPublication(saved);
    setConfirm(false);
    setMode(null);
    setInspection(null);
    setDraft(emptyDraft(dataset));
    toasts.success(notice);
    if (saved.validationStatus === "VALID") {
      setServices(parseServices(await callApi({ path: publicationServicesPath(saved.id) })));
    }
  }

  function handleSaveError(caught: unknown) {
    const apiError = asApiError(caught);
    if (apiError.kind !== "unauthorized") {
      toasts.error(describePublicationError(apiError));
    }
    setConfirm(false);
    void load(new AbortController().signal);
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
    <section className="publication-block">
      <div className="toolbar">
        <h2>{text("publicationTitle")}</h2>
        <div className="row-actions">
          {publication ? (
            <IconButton label={text("verifyPublication")} disabled={pending} onClick={() => void verify()}>
              <RefreshCw aria-hidden="true" />
            </IconButton>
          ) : null}
          {eligible && !published && mode === null ? (
            <>
              <button
                type="button"
                className="button secondary"
                disabled={pending}
                onClick={() => void openForm("publish")}
              >
                <Upload aria-hidden="true" size={16} />
                {text("publishNewLayer")}
              </button>
              <button
                type="button"
                className="button secondary"
                disabled={pending}
                onClick={() => void openForm("link")}
              >
                <Link2 aria-hidden="true" size={16} />
                {text("linkExistingLayer")}
              </button>
            </>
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
        <dl className="publication-facts">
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
          <div>
            <dt>{text("publicationOrigin")}</dt>
            <dd>{publication.layerManaged ? text("publicationCreated") : text("publicationLinked")}</dd>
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
        <section className="geoservices" aria-labelledby="geoservices-heading">
          <h3 id="geoservices-heading">{text("publicationGeoservices")}</h3>
          <ul className="service-list">
            <ServiceRow
              name={text("publicationWms")}
              hint={services.wmsAvailable ? text("publicationWmsHint") : text("publicationUnchecked")}
              url={services.wmsUrl}
              copyLabel={text("copyWms")}
              openLabel={text("openWms")}
              onCopied={() => toasts.success(text("urlCopied"))}
              onCopyFailed={() => toasts.error(text("urlCopyFailed"))}
            />
            <ServiceRow
              name={text("publicationWfs")}
              hint={services.wfsAvailable ? text("publicationWfsHint") : text("publicationUnchecked")}
              url={services.wfsUrl}
              copyLabel={text("copyWfs")}
              openLabel={text("openWfs")}
              onCopied={() => toasts.success(text("urlCopied"))}
              onCopyFailed={() => toasts.error(text("urlCopyFailed"))}
            />
          </ul>
        </section>
      ) : null}
      {mode === "publish" ? (
        <form className="form" onSubmit={requestPublish} noValidate>
          <InstanceFields
            draft={draft}
            targets={targets}
            workspaces={workspaces}
            pending={pending}
            onInstance={(value) => void chooseInstance(value)}
            onWorkspace={(value) => void chooseWorkspace(value)}
          />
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
            <button type="button" className="button secondary" disabled={pending} onClick={() => setMode(null)}>
              {text("cancel")}
            </button>
          </div>
        </form>
      ) : null}
      {mode === "link" ? (
        <form className="form" onSubmit={requestLink} noValidate>
          <InstanceFields
            draft={draft}
            targets={targets}
            workspaces={workspaces}
            pending={pending}
            onInstance={(value) => void chooseInstance(value)}
            onWorkspace={(value) => void chooseWorkspace(value)}
          />
          <label className="field" htmlFor="publication-existing-layer">
            <span>{text("publicationLayer")}</span>
            <select
              id="publication-existing-layer"
              value={draft.datastoreName && draft.layerName ? `${draft.datastoreName}::${draft.layerName}` : ""}
              disabled={pending || draft.workspaceName === ""}
              onChange={(event) => void chooseLayer(event.target.value)}
            >
              <option value="">{text("publicationChoose")}</option>
              {layers.map((item) => (
                <option key={layerKey(item)} value={layerKey(item)}>
                  {item.layerName} · {item.datastoreName}
                </option>
              ))}
            </select>
          </label>
          {inspection ? (
            <dl className="detail-facts">
              <div>
                <dt>{text("publicationDatastore")}</dt>
                <dd>{inspection.datastoreName}</dd>
              </div>
              <div>
                <dt>{text("publicationLayer")}</dt>
                <dd>
                  {inspection.workspaceName}:{inspection.layerName}
                </dd>
              </div>
              <div>
                <dt>{text("publicationSchema")}</dt>
                <dd>
                  {inspection.schemaName}.{inspection.nativeName}
                </dd>
              </div>
              <div>
                <dt>{text("sridLabel")}</dt>
                <dd>{inspection.srid}</dd>
              </div>
            </dl>
          ) : null}
          <div className="row-actions">
            <button type="submit" className="button" disabled={pending || inspection === null}>
              {text("linkExistingLayer")}
            </button>
            <button type="button" className="button secondary" disabled={pending} onClick={() => setMode(null)}>
              {text("cancel")}
            </button>
          </div>
        </form>
      ) : null}
      {confirm ? (
        <ConfirmDialog
          title={mode === "link" ? text("publicationLinkConfirmTitle") : text("publicationConfirmTitle")}
          description={
            mode === "link" ? text("publicationLinkConfirmBody") : text("publicationConfirmBody")
          }
          confirmLabel={mode === "link" ? text("linkExistingLayer") : text("publishDataset")}
          pending={pending}
          onCancel={() => setConfirm(false)}
          onConfirm={() => void (mode === "link" ? link() : publish())}
        />
      ) : null}
    </section>
  );
}

function InstanceFields({
  draft,
  targets,
  workspaces,
  pending,
  onInstance,
  onWorkspace,
}: {
  draft: PublicationDraft;
  targets: PublicationTarget[];
  workspaces: string[];
  pending: boolean;
  onInstance: (value: string) => void;
  onWorkspace: (value: string) => void;
}) {
  return (
    <>
      <label className="field" htmlFor="publication-instance">
        <span>{text("publicationInstance")}</span>
        <select
          id="publication-instance"
          value={draft.geoserverId}
          disabled={pending}
          onChange={(event) => onInstance(event.target.value)}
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
          onChange={(event) => onWorkspace(event.target.value)}
        >
          <option value="">{text("publicationChoose")}</option>
          {workspaces.map((workspace) => (
            <option key={workspace} value={workspace}>
              {workspace}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

function ServiceRow({
  name,
  hint,
  url,
  copyLabel,
  openLabel,
  onCopied,
  onCopyFailed,
}: {
  name: string;
  hint: string;
  url: string;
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
    <li className="service-row">
      <div className="service-copy">
        <span className="service-name">{name}</span>
        <span className="service-hint">{hint}</span>
      </div>
      <div className="service-actions">
        <IconButton label={copyLabel} onClick={() => void copy()}>
          <Copy aria-hidden="true" />
        </IconButton>
        <IconAnchor label={openLabel} href={url}>
          <ExternalLink aria-hidden="true" />
        </IconAnchor>
      </div>
    </li>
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

function layerKey(item: ExistingLayer): string {
  return `${item.datastoreName}::${item.layerName}`;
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

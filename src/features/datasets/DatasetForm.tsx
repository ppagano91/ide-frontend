import { Save } from "lucide-react";
import { useEffect, useState } from "react";
import { text } from "../../i18n/messages.ts";
import { asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import {
  datasetResourcesPath,
  parseResourceChoices,
  type Dataset,
  type DatasetResourceChoice,
} from "./api.ts";

export type DatasetDraft = {
  resourceId: string;
  code: string;
  name: string;
  description: string;
};

export function DatasetForm({
  dataset,
  pending,
  submitLabel,
  compactSubmit = false,
  onSubmit,
}: {
  dataset?: Dataset;
  pending: boolean;
  submitLabel: string;
  compactSubmit?: boolean;
  onSubmit: (draft: DatasetDraft) => void;
}) {
  const { callApi } = useAuth();
  const [choices, setChoices] = useState<DatasetResourceChoice[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<DatasetDraft>({
    resourceId: dataset ? String(dataset.resourceId) : "",
    code: dataset?.code ?? "",
    name: dataset?.name ?? "",
    description: dataset?.description ?? "",
  });

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const items: DatasetResourceChoice[] = [];
      let offset = 0;
      let total = 0;
      try {
        do {
          const page = parseResourceChoices(
            await callApi({ path: datasetResourcesPath(offset), signal: controller.signal }),
          );
          items.push(...page.items);
          total = page.total;
          offset += page.items.length;
        } while (offset < total && offset < 500);
        if (!controller.signal.aborted) {
          setChoices(items);
          setLoadError(null);
        }
      } catch (caught) {
        if (controller.signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind !== "unauthorized") {
          setLoadError(describeError(apiError));
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [callApi]);

  const available = choices.filter(
    (choice) => choice.datasetId === null || choice.datasetId === dataset?.id,
  );

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(draft);
      }}
    >
      {loadError ? (
        <p className="alert" role="alert">
          {loadError}
        </p>
      ) : null}
      <label className="field" htmlFor="dataset-resource">
        {text("datasetResource")}
        <select
          id="dataset-resource"
          required
          value={draft.resourceId}
          onChange={(event) => setDraft({ ...draft, resourceId: event.target.value })}
        >
          <option value="">{text("datasetResourceChoose")}</option>
          {available.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.schemaName}.{choice.objectName}
            </option>
          ))}
        </select>
      </label>
      <label className="field" htmlFor="dataset-code">
        {text("datasetCode")}
        <input
          id="dataset-code"
          required
          maxLength={128}
          value={draft.code}
          onChange={(event) => setDraft({ ...draft, code: event.target.value })}
        />
      </label>
      <label className="field" htmlFor="dataset-name">
        {text("datasetName")}
        <input
          id="dataset-name"
          required
          maxLength={256}
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
        />
      </label>
      <label className="field" htmlFor="dataset-description">
        {text("datasetDescription")}
        <textarea
          id="dataset-description"
          maxLength={4000}
          rows={4}
          value={draft.description}
          onChange={(event) => setDraft({ ...draft, description: event.target.value })}
        />
      </label>
      {compactSubmit ? (
        <div className="form-actions">
          <button type="submit" className="button" disabled={pending || draft.resourceId === ""}>
            <Save aria-hidden="true" size={16} />
            {pending ? text("working") : submitLabel}
          </button>
        </div>
      ) : (
        <button type="submit" className="button" disabled={pending || draft.resourceId === ""}>
          {pending ? text("working") : submitLabel}
        </button>
      )}
    </form>
  );
}

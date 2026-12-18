import { useState } from "react";
import { useNavigate } from "react-router";
import { BackLink } from "../../components/BackLink.tsx";
import { useToasts } from "../../components/toast-context.ts";
import { text } from "../../i18n/messages.ts";
import { asApiError } from "../../services/api/errors.ts";
import { describeDatasetError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import { parseDataset } from "./api.ts";
import { DatasetForm, type DatasetDraft } from "./DatasetForm.tsx";

export function DatasetCreatePage() {
  const { callApi } = useAuth();
  const navigate = useNavigate();
  const toasts = useToasts();
  const [pending, setPending] = useState(false);

  async function submit(draft: DatasetDraft) {
    setPending(true);
    try {
      const created = parseDataset(
        await callApi({
          path: "/api/v1/datasets",
          method: "POST",
          body: {
            resource_id: Number(draft.resourceId),
            code: draft.code,
            name: draft.name,
            description: draft.description.trim() === "" ? null : draft.description,
          },
        }),
      );
      navigate(`/admin/datasets/${created.id}`, { replace: true });
      toasts.success(text("datasetCreated"));
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind === "unauthorized") {
        return;
      }
      toasts.error(describeDatasetError(apiError));
      setPending(false);
    }
  }

  return (
    <section className="panel">
      <div className="toolbar">
        <div className="row-actions">
          <BackLink to="/admin/datasets" />
          <h1>{text("createDataset")}</h1>
        </div>
      </div>
      <DatasetForm pending={pending} submitLabel={text("createDataset")} onSubmit={(draft) => void submit(draft)} />
    </section>
  );
}

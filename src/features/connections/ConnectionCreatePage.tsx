import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useToasts } from "../../components/toast-context.ts";
import { text } from "../../i18n/messages.ts";
import { asApiError } from "../../services/api/errors.ts";
import { describeError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import { parseDataSource } from "./api.ts";
import { ConnectionForm, type ConnectionSubmission } from "./ConnectionForm.tsx";

export function ConnectionCreatePage() {
  const { callApi } = useAuth();
  const navigate = useNavigate();
  const toasts = useToasts();
  const [pending, setPending] = useState(false);

  async function submit(submission: ConnectionSubmission) {
    if (submission.mode !== "create") {
      return;
    }
    setPending(true);
    try {
      const created = parseDataSource(
        await callApi({
          path: "/api/v1/data-sources",
          method: "POST",
          body: submission.payload,
        }),
      );
      navigate(`/admin/conexiones/${created.id}`, { replace: true, state: "created" });
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind === "unauthorized") {
        return;
      }
      toasts.error(describeError(apiError));
      setPending(false);
    }
  }

  return (
    <section className="panel">
      <p>
        <Link to="/admin/conexiones">{text("backToConnections")}</Link>
      </p>
      <h1>{text("registerConnection")}</h1>
      <ConnectionForm mode="create" pending={pending} onSubmit={(submission) => void submit(submission)} />
    </section>
  );
}

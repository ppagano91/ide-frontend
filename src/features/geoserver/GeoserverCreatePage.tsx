import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useToasts } from "../../components/toast-context.ts";
import { text } from "../../i18n/messages.ts";
import { asApiError } from "../../services/api/errors.ts";
import { describeGeoserverError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import { parseGeoserver } from "./api.ts";
import { GeoserverForm, type GeoserverSubmission } from "./GeoserverForm.tsx";

export function GeoserverCreatePage() {
  const { callApi } = useAuth();
  const navigate = useNavigate();
  const toasts = useToasts();
  const [pending, setPending] = useState(false);

  async function submit(submission: GeoserverSubmission) {
    if (submission.mode !== "create") {
      return;
    }
    setPending(true);
    try {
      const created = parseGeoserver(
        await callApi({
          path: "/api/v1/geoserver/instances",
          method: "POST",
          body: submission.payload,
        }),
      );
      navigate(`/admin/geoserver/${created.id}`, { replace: true, state: "created" });
    } catch (caught) {
      const apiError = asApiError(caught);
      if (apiError.kind === "unauthorized") {
        return;
      }
      toasts.error(describeGeoserverError(apiError));
      setPending(false);
    }
  }

  return (
    <section className="panel">
      <p>
        <Link to="/admin/geoserver">{text("backToGeoserver")}</Link>
      </p>
      <h1>{text("registerGeoserver")}</h1>
      <GeoserverForm mode="create" pending={pending} onSubmit={(submission) => void submit(submission)} />
    </section>
  );
}

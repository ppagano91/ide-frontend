import { useState, type FormEvent } from "react";
import { text, type MessageKey } from "../../i18n/messages.ts";

export type GeoserverDraft = {
  name: string;
  baseUrl: string;
  username: string;
  password: string;
};

export type GeoserverSubmission =
  | { mode: "create"; payload: { name: string; base_url: string; username: string; password: string } }
  | { mode: "edit"; draft: GeoserverDraft };

const emptyDraft: GeoserverDraft = {
  name: "",
  baseUrl: "",
  username: "",
  password: "",
};

export function GeoserverForm({
  mode,
  initial,
  pending,
  onSubmit,
}: {
  mode: "create" | "edit";
  initial?: GeoserverDraft;
  pending: boolean;
  onSubmit: (submission: GeoserverSubmission) => void;
}) {
  const [draft, setDraft] = useState<GeoserverDraft>(initial ?? emptyDraft);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const prefix = mode === "create" ? "geoserver-create" : "geoserver-edit";

  function update(field: keyof GeoserverDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextProblem = geoserverProblem(draft, mode);
    setProblem(nextProblem);
    if (nextProblem) {
      return;
    }
    if (mode === "create") {
      onSubmit({
        mode,
        payload: {
          name: draft.name.trim(),
          base_url: draft.baseUrl.trim(),
          username: draft.username.trim(),
          password: draft.password,
        },
      });
      return;
    }
    onSubmit({ mode, draft });
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      {problem ? (
        <p className="alert" role="alert">
          {text(problem)}
        </p>
      ) : null}
      <label className="field" htmlFor={`${prefix}-name`}>
        <span>{text("name")}</span>
        <input
          id={`${prefix}-name`}
          value={draft.name}
          disabled={pending}
          onChange={(event) => update("name", event.target.value)}
        />
      </label>
      <label className="field" htmlFor={`${prefix}-url`}>
        <span>{text("geoserverUrl")}</span>
        <input
          id={`${prefix}-url`}
          value={draft.baseUrl}
          disabled={pending}
          onChange={(event) => update("baseUrl", event.target.value)}
        />
      </label>
      <label className="field" htmlFor={`${prefix}-username`}>
        <span>{text("username")}</span>
        <input
          id={`${prefix}-username`}
          value={draft.username}
          disabled={pending}
          autoComplete="username"
          onChange={(event) => update("username", event.target.value)}
        />
      </label>
      {mode === "create" ? (
        <label className="field" htmlFor={`${prefix}-password`}>
          <span>{text("password")}</span>
          <input
            id={`${prefix}-password`}
            type="password"
            autoComplete="new-password"
            value={draft.password}
            disabled={pending}
            onChange={(event) => update("password", event.target.value)}
          />
        </label>
      ) : null}
      <div className="actions">
        <button type="submit" className="button" disabled={pending}>
          {mode === "create" ? text("registerGeoserver") : text("save")}
        </button>
      </div>
    </form>
  );
}

function geoserverProblem(draft: GeoserverDraft, mode: "create" | "edit"): MessageKey | null {
  if (draft.name.trim() === "" || draft.baseUrl.trim() === "" || draft.username.trim() === "") {
    return "geoserverRequired";
  }
  if (mode === "create" && draft.password === "") {
    return "geoserverRequired";
  }
  return null;
}

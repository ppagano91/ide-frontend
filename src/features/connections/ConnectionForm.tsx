import { useState, type FormEvent } from "react";
import { text, type MessageKey } from "../../i18n/messages.ts";
import { connectionProblem, createPayload, type ConnectionDraft, type ConnectionPayload } from "./fields.ts";

export type ConnectionSubmission =
  | { mode: "create"; payload: ConnectionPayload }
  | { mode: "edit"; draft: ConnectionDraft };

const emptyDraft: ConnectionDraft = {
  name: "",
  host: "",
  port: "5432",
  databaseName: "",
  username: "",
  password: "",
};

export function ConnectionForm({
  mode,
  initial,
  pending,
  onSubmit,
  onCancel,
}: {
  mode: "create" | "edit";
  initial?: ConnectionDraft;
  pending: boolean;
  onSubmit: (payload: ConnectionSubmission) => void;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState<ConnectionDraft>(initial ?? emptyDraft);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const prefix = mode === "create" ? "create" : "edit";

  function update(field: keyof ConnectionDraft, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextProblem = connectionProblem(draft, mode);
    setProblem(nextProblem);
    if (nextProblem) {
      return;
    }
    onSubmit(mode === "create" ? { mode, payload: createPayload(draft) } : { mode, draft });
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      {mode === "create" ? <p className="hint">{text("createHint")}</p> : <p className="hint">{text("editHint")}</p>}
      {problem ? (
        <p className="alert" role="alert">
          {text(problem)}
        </p>
      ) : null}
      <Field
        id={`${prefix}-name`}
        label={text("name")}
        value={draft.name}
        disabled={pending}
        onChange={(value) => update("name", value)}
      />
      <Field
        id={`${prefix}-host`}
        label={text("host")}
        value={draft.host}
        disabled={pending}
        hint={text("hostHint")}
        onChange={(value) => update("host", value)}
      />
      <Field
        id={`${prefix}-port`}
        label={text("port")}
        value={draft.port}
        disabled={pending}
        inputMode="numeric"
        onChange={(value) => update("port", value)}
      />
      <Field
        id={`${prefix}-database`}
        label={text("databaseName")}
        value={draft.databaseName}
        disabled={pending}
        onChange={(value) => update("databaseName", value)}
      />
      <Field
        id={`${prefix}-username`}
        label={text("username")}
        value={draft.username}
        disabled={pending}
        autoComplete="off"
        onChange={(value) => update("username", value)}
      />
      {mode === "create" ? (
        <Field
          id={`${prefix}-credential`}
          label={text("password")}
          value={draft.password}
          disabled={pending}
          type="password"
          autoComplete="new-password"
          onChange={(value) => update("password", value)}
        />
      ) : null}
      <div className="actions">
        <button type="submit" className="button" disabled={pending}>
          {pending ? text("working") : mode === "create" ? text("registerConnection") : text("saveChanges")}
        </button>
        {onCancel ? (
          <button type="button" className="button secondary" onClick={onCancel} disabled={pending}>
            {text("cancel")}
          </button>
        ) : null}
      </div>
    </form>
  );
}

function Field({
  id,
  label,
  value,
  disabled,
  hint,
  type = "text",
  autoComplete,
  inputMode,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  disabled: boolean;
  hint?: string;
  type?: "text" | "password";
  autoComplete?: string;
  inputMode?: "numeric";
  onChange: (value: string) => void;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        disabled={disabled}
        autoComplete={autoComplete}
        inputMode={inputMode}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

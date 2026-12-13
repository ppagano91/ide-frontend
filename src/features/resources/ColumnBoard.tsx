import { Pencil } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { IconButton } from "../../components/IconButton.tsx";
import { text, type MessageKey } from "../../i18n/messages.ts";
import { asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeResourceError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import {
  clearDisplaySridBody,
  columnConfigPath,
  columnPatch,
  displaySridChange,
  displaySridPath,
  parseRegisteredResource,
  parseResourceColumn,
  type ColumnDraft,
  type RegisteredResource,
  type RequiredChoice,
  type ResourceColumn,
} from "./catalog-api.ts";

const IDENTIFIER = /^[a-z_][a-z0-9_]{0,62}$/;

export function ColumnBoard({
  resource,
  columns,
  onResource,
  onColumns,
}: {
  resource: RegisteredResource;
  columns: ResourceColumn[];
  onResource: (resource: RegisteredResource) => void;
  onColumns: (columns: ResourceColumn[]) => void;
}) {
  const [params, setParams] = useSearchParams();
  const requested = params.get("column");
  const columnName = requested && IDENTIFIER.test(requested) ? requested : null;
  const selected = columns.find((column) => column.name === columnName) ?? null;
  const hasPrimaryKey = columns.some((column) => column.inPrimaryKey);
  const hasGeometry = columns.some((column) => column.geometry !== null);

  return (
    <section className="panel">
      <h2>{text("columnsTitle")}</h2>
      {!hasPrimaryKey ? <p className="pending">{text("noPrimaryKeyColumn")}</p> : null}
      {!hasGeometry && resource.displaySrid === null ? (
        <p className="pending">{text("noGeometryConfig")}</p>
      ) : null}
      {hasGeometry || resource.displaySrid !== null ? (
        <SpatialConfig resource={resource} columns={columns} onResource={onResource} />
      ) : null}
      {selected ? (
        <ColumnForm
          key={selected.name}
          resourceId={resource.id}
          column={selected}
          columns={columns}
          onBack={() =>
            setParams((current) => {
              const next = new URLSearchParams(current);
              next.delete("column");
              return next;
            })
          }
          onSaved={(saved) => onColumns(columns.map((item) => (item.name === saved.name ? saved : item)))}
        />
      ) : (
        <ColumnTable
          columns={columns}
          missing={columnName !== null && selected === null}
          onChoose={(name) =>
            setParams((current) => {
              const next = new URLSearchParams(current);
              next.set("column", name);
              return next;
            })
          }
        />
      )}
    </section>
  );
}

function ColumnTable({
  columns,
  missing,
  onChoose,
}: {
  columns: ResourceColumn[];
  missing: boolean;
  onChoose: (name: string) => void;
}) {
  return (
    <>
      {missing ? (
        <p className="alert" role="alert">
          {text("columnMissing")}
        </p>
      ) : null}
      <div className="table-wrap">
        <table>
          <caption className="sr-only">{text("columnsTitle")}</caption>
          <thead>
            <tr>
              <th scope="col">{text("postgresName")}</th>
              <th scope="col">{text("dataType")}</th>
              <th scope="col">{text("ordinal")}</th>
              <th scope="col">{text("inPrimaryKey")}</th>
              <th scope="col">{text("geometries")}</th>
              <th scope="col">{text("displayOrder")}</th>
              <th scope="col">{text("displayNames")}</th>
              <th scope="col">{text("visibility")}</th>
              <th scope="col">{text("editable")}</th>
              <th scope="col">{text("requiredField")}</th>
              <th scope="col">{text("primaryGeometry")}</th>
              <th scope="col">{text("configureColumn")}</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((column) => (
              <tr key={column.name}>
                <th scope="row">{column.name}</th>
                <td>{column.dataType}</td>
                <td>{column.ordinal}</td>
                <td>{column.inPrimaryKey ? text("yes") : text("no")}</td>
                <td>{column.geometry ? text("geometryColumn") : text("notGeometry")}</td>
                <td>{column.displayOrder ?? text("unspecified")}</td>
                <td>{labelsText(column.displayNames)}</td>
                <td>{column.isVisible ? text("yes") : text("no")}</td>
                <td>{column.isEditable ? text("yes") : text("no")}</td>
                <td>{requiredText(column.isRequired)}</td>
                <td>{column.isPrimaryGeometry ? text("yes") : text("no")}</td>
                <td>
                  <IconButton label={text("configureColumn")} onClick={() => onChoose(column.name)}>
                    <Pencil aria-hidden="true" size={18} />
                  </IconButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function ColumnForm({
  resourceId,
  column,
  columns,
  onBack,
  onSaved,
}: {
  resourceId: number;
  column: ResourceColumn;
  columns: ResourceColumn[];
  onBack: () => void;
  onSaved: (column: ResourceColumn) => void;
}) {
  const { callApi } = useAuth();
  const [draft, setDraft] = useState<ColumnDraft>(() => draftFrom(column));
  const [language, setLanguage] = useState("");
  const [label, setLabel] = useState("");
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const blocked =
    !column.isPrimaryGeometry && columns.some((item) => item.name !== column.name && item.isPrimaryGeometry);

  async function save(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    setError(null);
    const merged = withPending(draft, language, label);
    if (!merged.ok) {
      setProblem(merged.problem);
      return;
    }
    const result = columnPatch(column, merged.draft, columns);
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    setDraft(merged.draft);
    setLanguage("");
    setLabel("");
    if (result.body === null) {
      setProblem(null);
      setNotice(text("columnUnchanged"));
      return;
    }
    setPending(true);
    try {
      const saved = parseResourceColumn(
        await callApi({
          path: columnConfigPath(resourceId, column.name),
          method: "PATCH",
          body: result.body,
        }),
      );
      onSaved(saved);
      setDraft(draftFrom(saved));
      setProblem(null);
      setNotice(text("columnSaved"));
    } catch (caught) {
      if (isAbortError(caught)) {
        return;
      }
      setError(describeResourceError(asApiError(caught)));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form" onSubmit={(event) => void save(event)}>
      <div className="toolbar">
        <h3>{text("columnConfigTitle")}</h3>
        <button type="button" className="button secondary" onClick={onBack}>
          {text("backToColumns")}
        </button>
      </div>
      <p className="hint">{text("columnHints")}</p>
      <p>
        {text("postgresName")}: {column.name}. {column.dataType}. {text("ordinal")}: {column.ordinal}.
      </p>
      <p>
        {text("inPrimaryKey")}: {column.inPrimaryKey ? text("yes") : text("no")}. {text("inForeignKey")}:{" "}
        {column.inForeignKey ? text("yes") : text("no")}.
      </p>
      {column.geometry ? (
        <p>
          {text("geometryColumn")}: {column.geometry.storage}
          {column.geometry.geometryType ? `, ${column.geometry.geometryType}` : ""}. {text("sourceSrid")}:{" "}
          {column.geometry.srid ?? text("unspecified")}.
        </p>
      ) : null}
      {column.generated ? <p>{text("generatedColumn")}</p> : null}
      {column.identity === "always" ? <p>{text("identityAlways")}</p> : null}
      {column.identity === "by_default" ? <p>{text("identityDefault")}</p> : null}
      {!column.structurallyEditable ? <p className="hint">{text("structurallyNotEditable")}</p> : null}
      {problem ? (
        <p className="alert" role="alert">
          {text(problem)}
        </p>
      ) : null}
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}
      <label className="field" htmlFor="column-order">
        {text("displayOrder")}
        <input
          id="column-order"
          inputMode="numeric"
          value={draft.displayOrder}
          onChange={(event) => setDraft({ ...draft, displayOrder: event.target.value })}
        />
      </label>
      <fieldset className="form">
        <legend>{text("displayNames")}</legend>
        {Object.entries(draft.displayNames).map(([code, value]) => (
          <div className="actions" key={code}>
            <span>
              {code}: {value}
            </span>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                const next = { ...draft.displayNames };
                delete next[code];
                setDraft({ ...draft, displayNames: next });
              }}
            >
              {text("removeLabel")} {code}
            </button>
          </div>
        ))}
        <label className="field" htmlFor="column-language">
          {text("language")}
          <input
            id="column-language"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          />
        </label>
        <label className="field" htmlFor="column-label">
          {text("labelText")}
          <input id="column-label" value={label} onChange={(event) => setLabel(event.target.value)} />
        </label>
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            const added = withPending(draft, language, label);
            if (!added.ok) {
              setProblem(added.problem);
              return;
            }
            setDraft(added.draft);
            setLanguage("");
            setLabel("");
            setProblem(null);
          }}
        >
          {text("addLabel")}
        </button>
      </fieldset>
      <label className="field" htmlFor="column-visible">
        {text("visibility")}
        <input
          id="column-visible"
          type="checkbox"
          checked={draft.isVisible}
          aria-describedby="visibility-hint"
          onChange={(event) => setDraft({ ...draft, isVisible: event.target.checked })}
        />
      </label>
      <p id="visibility-hint" className="hint">
        {text("visibilityHint")}
      </p>
      <label className="field" htmlFor="column-editable">
        {text("editable")}
        <input
          id="column-editable"
          type="checkbox"
          checked={draft.isEditable}
          disabled={!column.structurallyEditable}
          onChange={(event) => setDraft({ ...draft, isEditable: event.target.checked })}
        />
      </label>
      <label className="field" htmlFor="column-required">
        {text("requiredField")}
        <select
          id="column-required"
          value={draft.isRequired}
          onChange={(event) =>
            setDraft({ ...draft, isRequired: event.target.value as RequiredChoice })
          }
        >
          <option value="unset">{text("requiredUnset")}</option>
          <option value="true">{text("yes")}</option>
          <option value="false">{text("no")}</option>
        </select>
      </label>
      {column.geometry ? (
        <>
          <label className="field" htmlFor="column-primary">
            {text("primaryGeometry")}
            <input
              id="column-primary"
              type="checkbox"
              checked={draft.isPrimaryGeometry}
              disabled={blocked && !draft.isPrimaryGeometry}
              onChange={(event) => setDraft({ ...draft, isPrimaryGeometry: event.target.checked })}
            />
          </label>
          {blocked ? <p className="hint">{text("primaryGeometryHint")}</p> : null}
        </>
      ) : null}
      <button type="submit" className="button" disabled={pending}>
        {pending ? text("working") : text("saveColumn")}
      </button>
    </form>
  );
}

function SpatialConfig({
  resource,
  columns,
  onResource,
}: {
  resource: RegisteredResource;
  columns: ResourceColumn[];
  onResource: (resource: RegisteredResource) => void;
}) {
  const { callApi } = useAuth();
  const [value, setValue] = useState(resource.displaySrid === null ? "" : String(resource.displaySrid));
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const origins = columns.flatMap((column) => {
    const geometry = column.geometry;
    if (geometry === null) {
      return [];
    }
    const origin = geometry.srid === null ? text("unspecified") : String(geometry.srid);
    return [`${column.name}: ${origin}`];
  });

  async function save(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    setError(null);
    const change = displaySridChange(resource.displaySrid, value);
    if (!change.ok) {
      setProblem(change.problem);
      return;
    }
    if (change.body === null) {
      setProblem(null);
      setNotice(text("displaySridUnchanged"));
      return;
    }
    await send(change.body, "displaySridSaved");
  }

  async function clear() {
    const body = clearDisplaySridBody(resource.displaySrid);
    if (body === null) {
      setClearing(false);
      setNotice(text("displaySridUnchanged"));
      return;
    }
    await send(body, "displaySridCleared");
    setClearing(false);
  }

  async function send(body: { display_srid: number | null }, noticeKey: MessageKey) {
    setPending(true);
    setProblem(null);
    try {
      const saved = parseRegisteredResource(
        await callApi({ path: displaySridPath(resource.id), method: "PATCH", body }),
      );
      onResource(saved);
      setValue(saved.displaySrid === null ? "" : String(saved.displaySrid));
      setNotice(text(noticeKey));
    } catch (caught) {
      if (!isAbortError(caught)) {
        setError(describeResourceError(asApiError(caught)));
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form" onSubmit={(event) => void save(event)}>
      <h3>{text("displaySrid")}</h3>
      <p className="hint">{text("displaySridHint")}</p>
      {origins.length > 0 ? (
        <p>
          {text("sourceSrid")}: {origins.join(", ")}
        </p>
      ) : null}
      {problem ? (
        <p className="alert" role="alert">
          {text(problem)}
        </p>
      ) : null}
      {error ? (
        <p className="alert" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}
      <label className="field" htmlFor="display-srid">
        {text("displaySrid")}
        <input
          id="display-srid"
          inputMode="numeric"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </label>
      <div className="actions">
        <button type="submit" className="button" disabled={pending}>
          {pending ? text("working") : text("saveDisplaySrid")}
        </button>
        <button
          type="button"
          className="button secondary"
          onClick={() => setClearing(true)}
          disabled={pending}
        >
          {text("clearDisplaySrid")}
        </button>
      </div>
      {clearing ? (
        <ConfirmDialog
          title={text("clearSridTitle")}
          description={text("clearSridBody")}
          confirmLabel={text("confirmClearSrid")}
          pending={pending}
          onCancel={() => setClearing(false)}
          onConfirm={() => void clear()}
        />
      ) : null}
    </form>
  );
}

function draftFrom(column: ResourceColumn): ColumnDraft {
  return {
    displayNames: { ...(column.displayNames ?? {}) },
    displayOrder: column.displayOrder === null ? "" : String(column.displayOrder),
    isVisible: column.isVisible,
    isEditable: column.isEditable,
    isRequired: column.isRequired === null ? "unset" : column.isRequired ? "true" : "false",
    isPrimaryGeometry: column.isPrimaryGeometry,
  };
}

function withPending(
  draft: ColumnDraft,
  language: string,
  label: string,
): { ok: true; draft: ColumnDraft } | { ok: false; problem: MessageKey } {
  const code = language.trim();
  const value = label.trim();
  if (code === "" && value === "") {
    return { ok: true, draft };
  }
  if (!/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/.test(code)) {
    return { ok: false, problem: "languageInvalid" };
  }
  if (value === "" || value.length > 128) {
    return { ok: false, problem: "labelInvalid" };
  }
  if (code in draft.displayNames) {
    return { ok: false, problem: "labelDuplicate" };
  }
  return { ok: true, draft: { ...draft, displayNames: { ...draft.displayNames, [code]: value } } };
}

function labelsText(labels: Record<string, string> | null): string {
  if (!labels || Object.keys(labels).length === 0) {
    return text("unspecified");
  }
  return Object.entries(labels)
    .map(([language, label]) => `${language}: ${label}`)
    .join(", ");
}

function requiredText(value: boolean | null): string {
  if (value === null) {
    return text("requiredUnset");
  }
  return value ? text("yes") : text("no");
}

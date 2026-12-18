import { Pencil, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useBlocker, useSearchParams } from "react-router";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { HeaderHint } from "../../components/HeaderHint.tsx";
import { IconButton } from "../../components/IconButton.tsx";
import { SidePanel } from "../../components/SidePanel.tsx";
import { useToasts } from "../../components/toast-context.ts";
import { useTooltip } from "../../components/use-tooltip.tsx";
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
  function closeColumn() {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete("column");
      return next;
    });
  }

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
      {selected ? (
        <SidePanel labelledBy="column-panel-title" onClose={closeColumn}>
          <ColumnForm
            key={selected.name}
            resourceId={resource.id}
            column={selected}
            columns={columns}
            onSaved={(saved) => onColumns(columns.map((item) => (item.name === saved.name ? saved : item)))}
          />
        </SidePanel>
      ) : null}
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
              <th scope="col">
                <HeaderHint label={text("columnHeader")} description={text("postgresName")} />
              </th>
              <th scope="col">
                <HeaderHint label={text("typeHeader")} description={text("dataType")} />
              </th>
              <th scope="col">
                <HeaderHint label={text("pkHeader")} description={text("inPrimaryKey")} />
              </th>
              <th scope="col">
                <HeaderHint label={text("geometryHeader")} description={text("geometryColumn")} />
              </th>
              <th scope="col">
                <HeaderHint label={text("visibleHeader")} description={text("visibility")} />
              </th>
              <th scope="col">
                <HeaderHint label={text("orderHeader")} description={text("displayOrder")} />
              </th>
              <th scope="col" className="actions-col">
                {text("actionsColumn")}
              </th>
            </tr>
          </thead>
          <tbody>
            {columns.map((column) => (
              <tr key={column.name}>
                <th scope="row">{column.name}</th>
                <td>{column.dataType}</td>
                <td>{column.inPrimaryKey ? text("yes") : text("no")}</td>
                <td>{column.geometry ? text("yes") : text("no")}</td>
                <td>{column.isVisible ? text("yes") : text("no")}</td>
                <td>{column.displayOrder ?? text("unspecified")}</td>
                <td className="actions-col">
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
  onSaved,
}: {
  resourceId: number;
  column: ResourceColumn;
  columns: ResourceColumn[];
  onSaved: (column: ResourceColumn) => void;
}) {
  const { callApi } = useAuth();
  const [draft, setDraft] = useState<ColumnDraft>(() => draftFrom(column));
  const [baseline, setBaseline] = useState<ColumnDraft>(() => draftFrom(column));
  const [language, setLanguage] = useState("");
  const [label, setLabel] = useState("");
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const [pending, setPending] = useState(false);
  const toasts = useToasts();
  const blocker = useBlocker(label.trim() !== "" || !sameDraft(draft, baseline));
  const blocked =
    !column.isPrimaryGeometry && columns.some((item) => item.name !== column.name && item.isPrimaryGeometry);
  const languageOptions = PREFERRED_LANGUAGES.filter((code) => !(code in draft.displayNames));
  const selectedLanguage: string =
    languageOptions.find((code) => code === language) ?? languageOptions[0] ?? "";

  async function save(event: FormEvent) {
    event.preventDefault();
    const merged = withPending(draft, selectedLanguage, label, false);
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
      toasts.success(text("columnUnchanged"));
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
      const next = draftFrom(saved);
      setDraft(next);
      setBaseline(next);
      setProblem(null);
      toasts.success(text("columnSaved"));
    } catch (caught) {
      if (isAbortError(caught)) {
        return;
      }
      toasts.error(describeResourceError(asApiError(caught)));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
    <form className="form" noValidate onSubmit={(event) => void save(event)}>
      <div className="toolbar">
        <div>
          <p className="eyebrow">{text("columnConfigTitle")}</p>
          <h3 id="column-panel-title">{column.name}</h3>
          <p className="hint">{column.dataType}</p>
        </div>
      </div>
      <dl className="detail-facts">
        <div>
          <dt>{text("sourcePosition")}</dt>
          <dd>{column.ordinal}</dd>
        </div>
        <div>
          <dt>{text("inPrimaryKey")}</dt>
          <dd>{column.inPrimaryKey ? text("yes") : text("no")}</dd>
        </div>
        <div>
          <dt>{text("inForeignKey")}</dt>
          <dd>{column.inForeignKey ? text("yes") : text("no")}</dd>
        </div>
      </dl>
      {column.generated ? <p className="hint">{text("generatedColumn")}</p> : null}
      {column.identity === "always" ? <p className="hint">{text("identityAlways")}</p> : null}
      {column.identity === "by_default" ? <p className="hint">{text("identityDefault")}</p> : null}
      {!column.structurallyEditable ? <p className="hint">{text("structurallyNotEditable")}</p> : null}
      {problem ? (
        <p className="alert" role="alert">
          {text(problem)}
        </p>
      ) : null}
      <section className="panel-section">
        <h4>{text("displayNames")}</h4>
        <div className="panel-subsection">
          <h5 id="configured-labels">{text("configuredLabels")}</h5>
          {Object.keys(draft.displayNames).length === 0 ? (
            <p className="hint">{text("labelsEmpty")}</p>
          ) : (
            <ul className="label-list" aria-labelledby="configured-labels">
              {Object.entries(draft.displayNames).map(([code, value]) => (
                <li className="label-chip" key={code}>
                  <span className="label-code">{code}</span>
                  <span className="label-name">{value}</span>
                  <IconButton
                    className="compact"
                    label={`${text("removeLabel")} ${code}`}
                    onClick={() => {
                      const next = { ...draft.displayNames };
                      delete next[code];
                      setDraft({ ...draft, displayNames: next });
                    }}
                  >
                    <X aria-hidden="true" size={16} />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
        </div>
        {selectedLanguage !== "" ? (
          <div className="panel-subsection">
            <h5>{text("addLabel")}</h5>
            <label className="field" htmlFor="column-language">
              {text("language")}
              <select
                id="column-language"
                value={selectedLanguage}
                onChange={(event) => setLanguage(event.target.value)}
              >
                {languageOptions.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </label>
            <label className="field" htmlFor="column-label">
              {text("labelText")}
              <input id="column-label" value={label} onChange={(event) => setLabel(event.target.value)} />
            </label>
            <button
              type="button"
              className="button secondary"
              onClick={() => {
                const added = withPending(draft, selectedLanguage, label, true);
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
              {text("addLabelAction")}
            </button>
          </div>
        ) : null}
      </section>
      <section className="panel-section">
        <h4>{text("presentationSection")}</h4>
        <label className="field" htmlFor="column-order">
          {text("displayOrder")}
          <input
            id="column-order"
            type="number"
            inputMode="numeric"
            min={1}
            max={10000}
            step={1}
            value={draft.displayOrder}
            onChange={(event) => setDraft({ ...draft, displayOrder: event.target.value })}
          />
        </label>
        <CheckControl
          id="column-visible"
          label={text("visibility")}
          hint={text("visibilityHint")}
          checked={draft.isVisible}
          onChange={(checked) => setDraft({ ...draft, isVisible: checked })}
        />
      </section>
      <section className="panel-section">
        <h4>{text("editingSection")}</h4>
        <CheckControl
          id="column-editable"
          label={text("editable")}
          checked={draft.isEditable}
          disabled={!column.structurallyEditable}
          onChange={(checked) => setDraft({ ...draft, isEditable: checked })}
        />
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
      </section>
      {column.geometry ? (
        <section className="panel-section">
          <h4>{text("geometrySection")}</h4>
          <p className="hint">
            {column.geometry.storage}
            {column.geometry.geometryType ? `, ${column.geometry.geometryType}` : ""}. {text("sourceSrid")}:{" "}
            {column.geometry.srid ?? text("unspecified")}.
          </p>
          <CheckControl
            id="column-primary"
            label={text("primaryGeometry")}
            checked={draft.isPrimaryGeometry}
            disabled={blocked && !draft.isPrimaryGeometry}
            onChange={(checked) => setDraft({ ...draft, isPrimaryGeometry: checked })}
          />
          {blocked ? <p className="hint">{text("primaryGeometryHint")}</p> : null}
        </section>
      ) : null}
      <button type="submit" className="button" disabled={pending}>
        {pending ? text("working") : text("saveColumn")}
      </button>
    </form>
    {blocker.state === "blocked" ? (
      <ConfirmDialog
        title={text("discardColumnTitle")}
        description={text("discardColumnBody")}
        confirmLabel={text("discard")}
        pending={false}
        onCancel={() => blocker.reset()}
        onConfirm={() => blocker.proceed()}
      />
    ) : null}
    </>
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
  const [pending, setPending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const toasts = useToasts();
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
    const change = displaySridChange(resource.displaySrid, value);
    if (!change.ok) {
      setProblem(change.problem);
      return;
    }
    if (change.body === null) {
      setProblem(null);
      toasts.success(text("displaySridUnchanged"));
      return;
    }
    await send(change.body, "displaySridSaved");
  }

  async function clear() {
    const body = clearDisplaySridBody(resource.displaySrid);
    if (body === null) {
      setClearing(false);
      toasts.success(text("displaySridUnchanged"));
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
      toasts.success(text(noticeKey));
    } catch (caught) {
      if (!isAbortError(caught)) {
        toasts.error(describeResourceError(asApiError(caught)));
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form spatial-card" onSubmit={(event) => void save(event)}>
      <h3>{text("displaySrid")}</h3>
      <p className="hint">{text("displaySridHint")}</p>
      <dl className="detail-facts">
        <div>
          <dt>{text("sourceSrid")}</dt>
          <dd>{origins.length > 0 ? origins.join(", ") : text("unspecified")}</dd>
        </div>
        <div>
          <dt>{text("displaySrid")}</dt>
          <dd>{resource.displaySrid === null ? text("unspecified") : String(resource.displaySrid)}</dd>
        </div>
      </dl>
      {problem ? (
        <p className="alert" role="alert">
          {text(problem)}
        </p>
      ) : null}
      <label className="field field-narrow" htmlFor="display-srid">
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
          confirmLabel={text("clearDisplaySrid")}
          pending={pending}
          onCancel={() => setClearing(false)}
          onConfirm={() => void clear()}
        />
      ) : null}
    </form>
  );
}

function sameDraft(left: ColumnDraft, right: ColumnDraft): boolean {
  const leftNames = Object.keys(left.displayNames).sort();
  const rightNames = Object.keys(right.displayNames).sort();
  return (
    leftNames.length === rightNames.length &&
    leftNames.every((code, index) => code === rightNames[index] && left.displayNames[code] === right.displayNames[code]) &&
    left.displayOrder === right.displayOrder &&
    left.isVisible === right.isVisible &&
    left.isEditable === right.isEditable &&
    left.isRequired === right.isRequired &&
    left.isPrimaryGeometry === right.isPrimaryGeometry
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

const PREFERRED_LANGUAGES = ["es", "en"] as const;

function CheckControl({
  id,
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const tip = useTooltip<HTMLLabelElement>(hint ?? "");
  return (
    <label
      className="check-row"
      htmlFor={id}
      ref={hint ? tip.ref : undefined}
      onMouseEnter={hint ? tip.onMouseEnter : undefined}
      onMouseLeave={hint ? tip.onMouseLeave : undefined}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onPointerDown={hint ? tip.onPointerDown : undefined}
        onFocus={hint ? tip.onFocus : undefined}
        onBlur={hint ? tip.onBlur : undefined}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{label}</span>
      {hint ? tip.tooltip : null}
    </label>
  );
}

function withPending(
  draft: ColumnDraft,
  language: string,
  label: string,
  strict: boolean,
): { ok: true; draft: ColumnDraft } | { ok: false; problem: MessageKey } {
  const code = language.trim();
  const value = label.trim();
  if (value === "") {
    if (!strict || code === "") {
      return { ok: true, draft };
    }
    return { ok: false, problem: "labelInvalid" };
  }
  if (!/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/.test(code)) {
    return { ok: false, problem: "languageInvalid" };
  }
  if (value.length > 128) {
    return { ok: false, problem: "labelInvalid" };
  }
  if (code in draft.displayNames) {
    return { ok: false, problem: "labelDuplicate" };
  }
  return { ok: true, draft: { ...draft, displayNames: { ...draft.displayNames, [code]: value } } };
}


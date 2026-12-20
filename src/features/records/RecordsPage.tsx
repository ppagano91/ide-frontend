import { Braces, ListFilter, MapPinned, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { SidePanel } from "../../components/SidePanel.tsx";
import { HeaderHint } from "../../components/HeaderHint.tsx";
import { IconButton } from "../../components/IconButton.tsx";
import { StatusBadge } from "../../components/StatusBadge.tsx";
import { pagePosition, pageRange } from "../../i18n/format.ts";
import { text, type MessageKey } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeResourceError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import { hasAnyPermission, PERMISSIONS } from "../auth/permissions.ts";
import { dataSourcesPath, parseDataSourcePage, type DataSource } from "../connections/api.ts";
import { objectTypeLabel } from "../resources/api.ts";
import {
  parseColumnPage,
  parseQueryablePage,
  parseQueryableResource,
  queryableResourcePath,
  queryableResourcesPath,
  resourceColumnsPath,
  type QueryableResource,
  type ResourceColumn,
} from "../resources/catalog-api.ts";
import {
  canSort,
  columnHeading,
  compileFilters,
  MAX_FILTERS,
  operatorsFor,
  operatorLabel,
  parseRecordPage,
  presentCell,
  readFilters,
  readLimit,
  readOffset,
  readSortBy,
  readSortOrder,
  RECORD_LIMITS,
  recordsPath,
  type CellView,
  type FilterDraft,
  type FilterOperator,
  type RecordColumnView,
  type RecordFilter,
  type RecordPage,
  type SortOrder,
} from "./records-api.ts";

export function RecordsPage() {
  const { permissions } = useAuth();
  const canListSources = hasAnyPermission(permissions, [PERMISSIONS.dataSourcesManage]);
  const [params, setParams] = useSearchParams();
  const sourceId = positiveId(params.get("source"));
  const resourceId = positiveId(params.get("resource"));
  const limit = readLimit(params.get("limit"));
  const offset = readOffset(params.get("offset"));
  const sortBy = readSortBy(params.get("sort_by"));
  const sortOrder = readSortOrder(params.get("sort_order"));
  const filtersParam = params.get("filters");
  const filters = useMemo(() => readFilters(filtersParam), [filtersParam]);

  function write(change: (next: URLSearchParams) => void) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      change(next);
      return next;
    });
  }

  return (
    <section className="panel">
      <h1>{text("recordsTitle")}</h1>
      <ResourcePicker
        canListSources={canListSources}
        sourceId={sourceId}
        resourceId={resourceId}
        onSource={(value) =>
          write((next) => {
            if (value === null) {
              next.delete("source");
            } else {
              next.set("source", String(value));
            }
            next.delete("resource");
            clearQuery(next);
          })
        }
        onResource={(value) =>
          write((next) => {
            if (value === null) {
              next.delete("resource");
            } else {
              next.set("resource", String(value));
            }
            clearQuery(next);
          })
        }
      />
      {resourceId === null ? <p className="hint">{text("recordsPrompt")}</p> : null}
      {resourceId !== null ? (
        <RecordBrowser
          key={resourceId}
          resourceId={resourceId}
          limit={limit}
          offset={offset}
          sortBy={sortBy}
          sortOrder={sortOrder}
          filters={filters}
          onQuery={(change) => write(change)}
        />
      ) : null}
    </section>
  );
}

function ResourcePicker({
  canListSources,
  sourceId,
  resourceId,
  onSource,
  onResource,
}: {
  canListSources: boolean;
  sourceId: number | null;
  resourceId: number | null;
  onSource: (sourceId: number | null) => void;
  onResource: (resourceId: number | null) => void;
}) {
  const { callApi } = useAuth();
  const [sources, setSources] = useState<DataSource[] | null>(null);
  const [resources, setResources] = useState<QueryableResource[] | null>(null);
  const [chosen, setChosen] = useState<QueryableResource | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const listed = parseQueryablePage(
          await callApi({ path: queryableResourcesPath(0, sourceId, 100), signal }),
        );
        if (signal.aborted) {
          return;
        }
        setResources(listed.items);
        setError(null);
      } catch (caught) {
        if (signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind === "unauthorized") {
          return;
        }
        setError(apiError);
      }
    },
    [callApi, sourceId],
  );

  useEffect(() => {
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (resourceId === null) {
      // oxlint-disable-next-line react/set-state-in-effect
      setChosen(null);
      return;
    }
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void (async () => {
      try {
        const next = parseQueryableResource(
          await callApi({ path: queryableResourcePath(resourceId), signal: controller.signal }),
        );
        if (!controller.signal.aborted) {
          setChosen(next);
        }
      } catch (caught) {
        if (!controller.signal.aborted && !isAbortError(caught) && asApiError(caught).kind !== "unauthorized") {
          setChosen(null);
        }
      }
    })();
    return () => controller.abort();
  }, [callApi, resourceId]);

  useEffect(() => {
    if (!canListSources) {
      return;
    }
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void (async () => {
      try {
        const listed = parseDataSourcePage(
          await callApi({ path: dataSourcesPath(0, 100), signal: controller.signal }),
        );
        if (!controller.signal.aborted) {
          setSources(listed.items);
        }
      } catch (caught) {
        if (!controller.signal.aborted && !isAbortError(caught) && asApiError(caught).kind !== "unauthorized") {
          setSources([]);
        }
      }
    })();
    return () => controller.abort();
  }, [callApi, canListSources]);

  return (
    <div className="filter-bar">
      {canListSources ? (
        <label className="field" htmlFor="record-source">
          {text("connectionLabel")}
          <select
            id="record-source"
            value={sourceId ?? ""}
            onChange={(event) => onSource(positiveId(event.target.value))}
          >
            <option value="">{text("allConnections")}</option>
            {(sources ?? []).map((source) => (
              <option key={source.id} value={source.id}>
                {source.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="field" htmlFor="record-resource">
        {text("chooseResource")}
        <select
          id="record-resource"
          value={resourceId ?? ""}
          onChange={(event) => onResource(positiveId(event.target.value))}
        >
          <option value="">{text("chooseResource")}</option>
          {pickerOptions(resources, chosen).map((resource) => (
            <option key={resource.id} value={resource.id} disabled={!resource.available}>
              {resourceLabel(resource)}
              {resource.available ? "" : ` (${text("inactiveSuffix")})`}
            </option>
          ))}
        </select>
      </label>
      {error ? (
        <p className="alert" role="alert">
          {describeResourceError(error)}
        </p>
      ) : null}
    </div>
  );
}

function RecordBrowser({
  resourceId,
  limit,
  offset,
  sortBy,
  sortOrder,
  filters,
  onQuery,
}: {
  resourceId: number;
  limit: number;
  offset: number;
  sortBy: string | null;
  sortOrder: SortOrder;
  filters: RecordFilter[];
  onQuery: (change: (next: URLSearchParams) => void) => void;
}) {
  const { callApi } = useAuth();
  const [resource, setResource] = useState<QueryableResource | null>(null);
  const [resourceError, setResourceError] = useState<ApiError | null>(null);
  const [resourceReady, setResourceReady] = useState(false);
  const [columns, setColumns] = useState<ResourceColumn[] | null>(null);
  const [page, setPage] = useState<RecordPage | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const inactive = resource !== null && !resource.available;
  const queryKey = JSON.stringify({ limit, offset, sortBy, sortOrder, filters });

  useEffect(() => {
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void (async () => {
      try {
        const next = parseQueryableResource(
          await callApi({ path: queryableResourcePath(resourceId), signal: controller.signal }),
        );
        if (controller.signal.aborted) {
          return;
        }
        setResource(next);
        setResourceError(null);
        setResourceReady(true);
      } catch (caught) {
        if (controller.signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind === "unauthorized") {
          return;
        }
        setResourceError(apiError);
        setResourceReady(true);
        setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [callApi, resourceId]);

  const load = useCallback(
    async (signal: AbortSignal) => {
      try {
        const [columnPayload, recordPayload] = await Promise.all([
          callApi({ path: resourceColumnsPath(resourceId), signal }),
          callApi({
            path: recordsPath(resourceId, { limit, offset, sortBy, sortOrder, filters }),
            signal,
          }),
        ]);
        if (signal.aborted) {
          return;
        }
        setColumns(parseColumnPage(columnPayload).columns);
        setPage(parseRecordPage(recordPayload));
        setError(null);
        setLoading(false);
      } catch (caught) {
        if (signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind === "unauthorized") {
          return;
        }
        try {
          const columnPayload = await callApi({ path: resourceColumnsPath(resourceId), signal });
          if (!signal.aborted) {
            setColumns(parseColumnPage(columnPayload).columns);
          }
        } catch {
          // The records error stays visible even when the column list also fails.
        }
        if (!signal.aborted) {
          setPage(null);
          setError(apiError);
          setLoading(false);
        }
      }
    },
    [callApi, filters, limit, offset, resourceId, sortBy, sortOrder],
  );

  useEffect(() => {
    if (!resourceReady || inactive || resourceError) {
      return;
    }
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(controller.signal);
    return () => controller.abort();
  }, [inactive, load, queryKey, resourceError, resourceReady]);

  const sortable = (columns ?? []).filter(canSort);
  const pages = page && page.limit > 0 ? Math.max(1, Math.ceil(page.total / page.limit)) : 1;
  const currentPage = page ? Math.floor(page.offset / page.limit) + 1 : 1;

  return (
    <>
      {resource ? <ResourceSummary resource={resource} /> : null}
      {resourceError ? (
        <p className="alert" role="alert">
          {describeResourceError(resourceError)}
        </p>
      ) : null}
      {inactive ? (
        <p className="alert" role="alert">
          {text("resourceInactiveQuery")}
        </p>
      ) : null}
      {!resourceReady ? <p role="status">{text("recordsLoading")}</p> : null}
      {resourceReady && !inactive && !resourceError ? (
        <>
          <div className="filter-bar">
            <label className="field" htmlFor="record-sort">
              {text("sortColumn")}
              <select
                id="record-sort"
                value={sortBy ?? ""}
                onChange={(event) =>
                  onQuery((next) => {
                    const value = event.target.value;
                    if (value) {
                      next.set("sort_by", value);
                    } else {
                      next.delete("sort_by");
                    }
                    next.delete("offset");
                  })
                }
              >
                <option value="">{text("sortDefault")}</option>
                {sortable.map((column) => (
                  <option key={column.name} value={column.name}>
                    {columnHeading(column.displayNames, column.name)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field" htmlFor="record-direction">
              {text("sortOrderLabel")}
              <select
                id="record-direction"
                value={sortOrder}
                onChange={(event) =>
                  onQuery((next) => {
                    next.set("sort_order", event.target.value);
                    next.delete("offset");
                  })
                }
              >
                <option value="asc">{text("sortAsc")}</option>
                <option value="desc">{text("sortDesc")}</option>
              </select>
            </label>
          </div>
          <FilterEditor
            columns={(columns ?? []).filter((column) => operatorsFor(column).length > 0)}
            applied={filters}
            onApply={(next) =>
              onQuery((params) => {
                if (next.length === 0) {
                  params.delete("filters");
                } else {
                  params.set("filters", JSON.stringify(next));
                }
                params.delete("offset");
              })
            }
          />
          {error ? (
            error.code === "unstable_order" ? (
              <p className="hint" data-request-id={error.requestId ?? undefined}>
                {describeResourceError(error)}
              </p>
            ) : (
              <p className="alert" role="alert">
                {describeResourceError(error)}
              </p>
            )
          ) : null}
          {loading ? <p role="status">{text("recordsLoading")}</p> : null}
          {page && !page.paginationStable ? <p className="hint">{text("paginationUnstable")}</p> : null}
          {page && page.total === 0 ? <p className="pending">{text("noRecords")}</p> : null}
          {page && page.columns.length > 0 ? (
            <RecordTable
              page={page}
              columns={columns}
              onInspect={setInspection}
            />
          ) : null}
          {page ? (
            <div className="toolbar">
              <p>
                {pageRange(page.offset, page.limit, page.total)}. {pagePosition(currentPage, pages)}
              </p>
              <label className="field field-narrow" htmlFor="record-limit">
                {text("recordPageSize")}
                <select
                  id="record-limit"
                  value={page.limit}
                  onChange={(event) =>
                    onQuery((next) => {
                      next.set("limit", event.target.value);
                      next.delete("offset");
                    })
                  }
                >
                  {RECORD_LIMITS.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
              <div className="actions">
                <button
                  type="button"
                  className="button secondary"
                  disabled={page.offset === 0}
                  onClick={() =>
                    onQuery((next) => {
                      const previous = Math.max(0, page.offset - page.limit);
                      if (previous === 0) {
                        next.delete("offset");
                      } else {
                        next.set("offset", String(previous));
                      }
                    })
                  }
                >
                  {text("previousPage")}
                </button>
                <button
                  type="button"
                  className="button secondary"
                  disabled={page.offset + page.limit >= page.total}
                  onClick={() =>
                    onQuery((next) => {
                      next.set("offset", String(page.offset + page.limit));
                    })
                  }
                >
                  {text("nextPage")}
                </button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
      {inspection ? <Inspector inspection={inspection} onClose={() => setInspection(null)} /> : null}
    </>
  );
}

function resourceLabel(resource: QueryableResource): string {
  const identity = `${resource.schemaName}.${resource.objectName}`;
  return resource.sourceName === "" ? identity : `${identity} · ${resource.sourceName}`;
}

function pickerOptions(
  resources: QueryableResource[] | null,
  chosen: QueryableResource | null,
): QueryableResource[] {
  const items = resources ?? [];
  if (chosen === null || items.some((item) => item.id === chosen.id)) {
    return items;
  }
  return [chosen, ...items];
}

function ResourceSummary({ resource }: { resource: QueryableResource }) {
  const typeKey = objectTypeLabel(resource.objectType);
  return (
    <article className="detail-card">
      <div>
        <p className="eyebrow">{text("recordsTitle")}</p>
        <h2>
          {resource.schemaName}.{resource.objectName}
        </h2>
        <StatusBadge tone={resource.available ? "ok" : "muted"}>
          {resource.available ? text("resourceActive") : text("resourceInactiveState")}
        </StatusBadge>
      </div>
      <dl className="detail-facts">
        <div>
          <dt>{text("schemaName")}</dt>
          <dd>{resource.schemaName}</dd>
        </div>
        <div>
          <dt>{text("name")}</dt>
          <dd>{resource.objectName}</dd>
        </div>
        <div>
          <dt>{text("objectType")}</dt>
          <dd>{typeKey ? text(typeKey) : resource.objectType}</dd>
        </div>
        <div>
          <dt>{text("connectionLabel")}</dt>
          <dd>{resource.sourceName === "" ? text("unspecified") : resource.sourceName}</dd>
        </div>
      </dl>
    </article>
  );
}

function RecordTable({
  page,
  columns,
  onInspect,
}: {
  page: RecordPage;
  columns: ResourceColumn[] | null;
  onInspect: (inspection: Inspection) => void;
}) {
  return (
    <div className="table-wrap">
      <table className="record-table">
        <caption className="sr-only">{text("recordsTitle")}</caption>
        <thead>
          <tr>
            {page.columns.map((column) => {
              const heading = columnHeading(column.displayNames, column.name);
              return (
                <th key={column.name} scope="col">
                  {heading === column.name ? (
                    heading
                  ) : (
                    <HeaderHint label={heading} description={column.name} />
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {page.items.map((row, index) => (
            <tr key={`${page.offset}-${index}`}>
              {page.columns.map((column) => {
                const cell = row.values.find((item) => item.column === column.name);
                const meta = columns?.find((item) => item.name === column.name);
                const view = presentCell(cell?.value ?? null, {
                  geometry: meta ? meta.geometry !== null : column.geometrySrid !== null || column.isPrimaryGeometry,
                  dataType: meta?.dataType ?? null,
                });
                return (
                  <td key={column.name}>
                    <Cell view={view} column={column} onInspect={onInspect} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cell({
  view,
  column,
  onInspect,
}: {
  view: CellView;
  column: RecordColumnView;
  onInspect: (inspection: Inspection) => void;
}) {
  if (view.kind === "null") {
    return <span className="cell-null">{text("nullValue")}</span>;
  }
  if (view.kind === "boolean") {
    return <span>{view.value ? text("yes") : text("no")}</span>;
  }
  if (view.kind === "json") {
    return (
      <IconButton
        label={text("viewJson")}
        onClick={() =>
          onInspect({
            title: columnHeading(column.displayNames, column.name),
            note: text("jsonValue"),
            body: JSON.stringify(view.value, null, 2),
          })
        }
      >
        <Braces aria-hidden="true" size={18} />
      </IconButton>
    );
  }
  if (view.kind === "geometry") {
    const srid = view.srid === null ? text("sridUnknown") : `${text("sridLabel")} ${view.srid}`;
    return (
      <span className="geometry-cell">
        <span>{view.omitted ? text("geometryOmitted") : text("geometryLabel")}</span>
        <span className="meta">{srid}</span>
        {!view.omitted && view.geojson !== null ? (
          <IconButton
            label={text("viewGeoJson")}
            onClick={() =>
              onInspect({
                title: columnHeading(column.displayNames, column.name),
                note: srid,
                body: JSON.stringify(view.geojson, null, 2),
              })
            }
          >
            <MapPinned aria-hidden="true" size={18} />
          </IconButton>
        ) : null}
      </span>
    );
  }
  return <span title={view.title}>{view.value}</span>;
}

function FilterEditor({
  columns,
  applied,
  onApply,
}: {
  columns: ResourceColumn[];
  applied: RecordFilter[];
  onApply: (filters: RecordFilter[]) => void;
}) {
  const [rows, setRows] = useState<FilterDraft[]>(() => draftsFrom(applied));
  const [problems, setProblems] = useState<Record<string, MessageKey>>({});
  const [open, setOpen] = useState(applied.length > 0);

  function apply() {
    const result = compileFilters(rows, columns);
    if (!result.ok) {
      setProblems(result.problems);
      return;
    }
    setProblems({});
    onApply(result.filters);
  }

  return (
    <details
      className="filter-panel"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{text("filtersTitle")}</summary>
      <div className="filter-editor">
        {rows.map((row, index) => {
          const column = columns.find((item) => item.name === row.column);
          const operators = column ? operatorsFor(column) : [];
          const booleanValue = row.operator === "is_null" || (column && column.dataType === "boolean");
          return (
            <div className="filter-row" key={row.id}>
              <label className="field" htmlFor={`${row.id}-column`}>
                {text("filterColumn")}
                <select
                  id={`${row.id}-column`}
                  value={row.column}
                  onChange={(event) => {
                    const nextColumn = columns.find((item) => item.name === event.target.value);
                    const nextOperators = nextColumn ? operatorsFor(nextColumn) : [];
                    setRows((current) =>
                      current.map((item) =>
                        item.id === row.id
                          ? {
                              ...item,
                              column: event.target.value,
                              operator: nextOperators.includes(item.operator)
                                ? item.operator
                                : (nextOperators[0] ?? "eq"),
                              value: "",
                            }
                          : item,
                      ),
                    );
                  }}
                >
                  <option value="">{text("filterColumn")}</option>
                  {columns.map((item) => (
                    <option key={item.name} value={item.name}>
                      {columnHeading(item.displayNames, item.name)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field" htmlFor={`${row.id}-operator`}>
                {text("filterOperator")}
                <select
                  id={`${row.id}-operator`}
                  value={operators.includes(row.operator) ? row.operator : (operators[0] ?? row.operator)}
                  onChange={(event) =>
                    setRows((current) =>
                      current.map((item) =>
                        item.id === row.id
                          ? { ...item, operator: event.target.value as FilterOperator, value: "" }
                          : item,
                      ),
                    )
                  }
                >
                  {(operators.length > 0 ? operators : [row.operator]).map((operator) => (
                    <option key={operator} value={operator}>
                      {text(operatorLabel(operator))}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field" htmlFor={`${row.id}-value`}>
                {text("filterValue")}
                {booleanValue ? (
                  <select
                    id={`${row.id}-value`}
                    value={row.value}
                    onChange={(event) =>
                      setRows((current) =>
                        current.map((item) => (item.id === row.id ? { ...item, value: event.target.value } : item)),
                      )
                    }
                  >
                    <option value="">{text("filterValue")}</option>
                    <option value="true">{text("yes")}</option>
                    <option value="false">{text("no")}</option>
                  </select>
                ) : (
                  <input
                    id={`${row.id}-value`}
                    value={row.value}
                    onChange={(event) =>
                      setRows((current) =>
                        current.map((item) => (item.id === row.id ? { ...item, value: event.target.value } : item)),
                      )
                    }
                  />
                )}
              </label>
              <IconButton
                label={`${text("removeFilter")} ${index + 1}`}
                onClick={() => setRows((current) => current.filter((item) => item.id !== row.id))}
              >
                <X aria-hidden="true" size={16} />
              </IconButton>
              {problems[row.id] ? (
                <p className="alert" role="alert">
                  {text(problems[row.id] ?? "filterValueRequired")}
                </p>
              ) : null}
            </div>
          );
        })}
        {problems.form ? (
          <p className="alert" role="alert">
            {text(problems.form)}
          </p>
        ) : null}
        <div className="actions">
          <button
            type="button"
            className="button secondary"
            disabled={rows.length >= MAX_FILTERS}
            onClick={() =>
              setRows((current) => [
                ...current,
                { id: `draft-${current.length + 1}-${Date.now()}`, column: "", operator: "eq", value: "" },
              ])
            }
          >
            {text("addFilter")}
          </button>
          <IconButton label={text("applyFilters")} onClick={apply}>
            <ListFilter aria-hidden="true" size={18} />
          </IconButton>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              setRows([{ id: "draft-1", column: "", operator: "eq", value: "" }]);
              setProblems({});
              onApply([]);
            }}
          >
            {text("clearFilters")}
          </button>
        </div>
      </div>
    </details>
  );
}

function Inspector({ inspection, onClose }: { inspection: Inspection; onClose: () => void }) {
  return (
    <SidePanel labelledBy="record-inspector-title" onClose={onClose}>
      <div className="toolbar">
        <div>
          <h2 id="record-inspector-title">{inspection.title}</h2>
          <p className="hint">{inspection.note}</p>
        </div>
      </div>
      <pre className="record-json">{inspection.body}</pre>
    </SidePanel>
  );
}

type Inspection = {
  title: string;
  note: string;
  body: string;
};

function draftsFrom(filters: readonly RecordFilter[]): FilterDraft[] {
  if (filters.length === 0) {
    return [{ id: "draft-1", column: "", operator: "eq", value: "" }];
  }
  return filters.map((filter, index) => ({
    id: `applied-${index}`,
    column: filter.column,
    operator: filter.operator,
    value: String(filter.value),
  }));
}

function clearQuery(params: URLSearchParams) {
  params.delete("offset");
  params.delete("sort_by");
  params.delete("sort_order");
  params.delete("filters");
}

function positiveId(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) {
    return null;
  }
  return Number(value);
}

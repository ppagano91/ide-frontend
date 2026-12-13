import { Eye, Plus, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ConfirmDialog } from "../../components/ConfirmDialog.tsx";
import { IconButton, IconLink } from "../../components/IconButton.tsx";
import { pageRange } from "../../i18n/format.ts";
import { text } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { dataSourcesPath, parseDataSourcePage, type DataSource } from "../connections/api.ts";
import { describeError, describeResourceError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import { hasAnyPermission, PERMISSIONS } from "../auth/permissions.ts";
import {
  parseRegisteredPage,
  parseRegisteredResource,
  registeredResourcesPath,
  registrationKey,
  REGISTERED_PAGE_SIZE,
  type RegisteredResource,
} from "./catalog-api.ts";
import { RegisteredResources } from "./RegisteredResources.tsx";
import {
  DISCOVERY_PAGE_SIZE,
  discoveredRelationPath,
  discoveredRelationsPath,
  discoveredSchemasPath,
  objectTypeLabel,
  parseNamePage,
  parseRelationDetail,
  parseRelationPage,
  type NamePage,
  type RelationDetail,
  type RelationPage,
} from "./api.ts";

const IDENTIFIER = /^[a-z_][a-z0-9_]{0,62}$/;

export function ResourcesPage() {
  const { callApi, permissions } = useAuth();
  const [params, setParams] = useSearchParams();
  const canList = hasAnyPermission(permissions, [PERMISSIONS.dataSourcesManage]);
  const canDiscover = hasAnyPermission(permissions, [PERMISSIONS.dataResourcesDiscover]);
  const canManage = hasAnyPermission(permissions, [PERMISSIONS.dataResourcesManage]);
  const section = params.get("section") === "registered" ? "registered" : "discover";
  const sourceId = positiveId(params.get("source"));
  const schemaName = identifier(params.get("schema"));
  const objectName = identifier(params.get("object"));

  const [sources, setSources] = useState<DataSource[] | null>(null);
  const [sourcesLoading, setSourcesLoading] = useState(canList && canDiscover);
  const [sourcesError, setSourcesError] = useState<ApiError | null>(null);
  const [sourceReload, setSourceReload] = useState(0);

  const [schemas, setSchemas] = useState<NamePage | null>(null);
  const [schemaOffset, setSchemaOffset] = useState(0);
  const [schemasLoading, setSchemasLoading] = useState(false);
  const [schemasError, setSchemasError] = useState<ApiError | null>(null);
  const [schemaReload, setSchemaReload] = useState(0);

  const [relations, setRelations] = useState<RelationPage | null>(null);
  const [relationOffset, setRelationOffset] = useState(0);
  const [relationsLoading, setRelationsLoading] = useState(false);
  const [relationsError, setRelationsError] = useState<ApiError | null>(null);
  const [relationReload, setRelationReload] = useState(0);

  const [detail, setDetail] = useState<RelationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<ApiError | null>(null);
  const [detailReload, setDetailReload] = useState(0);
  const [registeredIndex, setRegisteredIndex] = useState<Map<string, number> | null>(null);
  const [indexSchema, setIndexSchema] = useState<string | null>(null);
  const [indexError, setIndexError] = useState<ApiError | null>(null);
  const [pendingObject, setPendingObject] = useState<string | null>(null);
  const [registering, setRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<ApiError | null>(null);

  const selected = sources?.find((source) => source.id === sourceId) ?? null;

  const loadSources = useCallback(
    async (signal: AbortSignal) => {
      try {
        const page = parseDataSourcePage(await callApi({ path: dataSourcesPath(0, 100), signal }));
        if (signal.aborted) {
          return;
        }
        setSources(page.items);
        setSourcesError(null);
        setSourcesLoading(false);
      } catch (caught) {
        if (signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind === "unauthorized") {
          return;
        }
        setSourcesError(apiError);
        setSourcesLoading(false);
      }
    },
    [callApi],
  );

  useEffect(() => {
    if (section !== "discover" || !canList || !canDiscover) {
      return;
    }
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void loadSources(controller.signal);
    return () => controller.abort();
  }, [canDiscover, canList, loadSources, section, sourceReload]);

  useEffect(() => {
    if (section !== "discover" || !canDiscover || !selected?.isActive) {
      return;
    }
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void (async () => {
      try {
        const page = parseNamePage(
          await callApi({ path: discoveredSchemasPath(selected.id, schemaOffset), signal: controller.signal }),
        );
        if (controller.signal.aborted) {
          return;
        }
        setSchemas(page);
        setSchemasError(null);
        setSchemasLoading(false);
      } catch (caught) {
        if (controller.signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind === "unauthorized") {
          return;
        }
        setSchemasError(apiError);
        setSchemasLoading(false);
      }
    })();
    return () => controller.abort();
  }, [callApi, canDiscover, schemaOffset, schemaReload, section, selected]);

  useEffect(() => {
    if (section !== "discover" || !canDiscover || !selected?.isActive || !schemaName) {
      return;
    }
    const controller = new AbortController();
    const source = selected.id;
    // oxlint-disable-next-line react/set-state-in-effect
    void (async () => {
      try {
        const page = parseRelationPage(
          await callApi({
            path: discoveredRelationsPath(source, schemaName, relationOffset),
            signal: controller.signal,
          }),
        );
        if (controller.signal.aborted) {
          return;
        }
        setRelations(page);
        setRelationsError(null);
        setRelationsLoading(false);
      } catch (caught) {
        if (controller.signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind === "unauthorized") {
          return;
        }
        setRelationsError(apiError);
        setRelationsLoading(false);
      }
    })();
    return () => controller.abort();
  }, [callApi, canDiscover, relationOffset, relationReload, schemaName, section, selected]);

  useEffect(() => {
    if (section !== "discover" || !canDiscover || !selected?.isActive || !schemaName || !objectName) {
      return;
    }
    const controller = new AbortController();
    const source = selected.id;
    // oxlint-disable-next-line react/set-state-in-effect
    void (async () => {
      try {
        const next = parseRelationDetail(
          await callApi({
            path: discoveredRelationPath(source, schemaName, objectName),
            signal: controller.signal,
          }),
        );
        if (controller.signal.aborted) {
          return;
        }
        setDetail(next);
        setDetailError(null);
        setDetailLoading(false);
      } catch (caught) {
        if (controller.signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind === "unauthorized") {
          return;
        }
        setDetailError(apiError);
        setDetailLoading(false);
      }
    })();
    return () => controller.abort();
  }, [callApi, canDiscover, detailReload, objectName, schemaName, section, selected]);

  useEffect(() => {
    if (section !== "discover" || !canManage || !selected?.isActive || !schemaName) {
      return;
    }
    const controller = new AbortController();
    const source = selected.id;
    const schema = schemaName;
    // oxlint-disable-next-line react/set-state-in-effect
    void (async () => {
      try {
        const items: RegisteredResource[] = [];
        let offset = 0;
        let total = 0;
        do {
          const page = parseRegisteredPage(
            await callApi({
              path: registeredResourcesPath(offset, source),
              signal: controller.signal,
            }),
          );
          if (controller.signal.aborted) {
            return;
          }
          items.push(...page.items);
          total = page.total;
          offset += page.limit > 0 ? page.limit : REGISTERED_PAGE_SIZE;
          if (page.items.length === 0) {
            break;
          }
        } while (items.length < total);
        if (controller.signal.aborted) {
          return;
        }
        setRegisteredIndex(new Map(items.map((item) => [registrationKey(item.schemaName, item.objectName), item.id])));
        setIndexSchema(schema);
        setIndexError(null);
      } catch (caught) {
        if (controller.signal.aborted || isAbortError(caught)) {
          return;
        }
        const apiError = asApiError(caught);
        if (apiError.kind === "unauthorized") {
          return;
        }
        setRegisteredIndex(null);
        setIndexSchema(schema);
        setIndexError(apiError);
      }
    })();
    return () => controller.abort();
  }, [callApi, canManage, schemaName, section, selected]);

  function chooseSource(value: string) {
    setSchemas(null);
    setRelations(null);
    setDetail(null);
    setSchemaOffset(0);
    setRelationOffset(0);
    setSchemasLoading(value !== "");
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === "") {
        next.delete("source");
      } else {
        next.set("source", value);
      }
      next.delete("schema");
      next.delete("object");
      return next;
    });
    setRegisteredIndex(null);
    setIndexSchema(null);
    setIndexError(null);
  }

  function chooseSchema(value: string) {
    setRelations(null);
    setDetail(null);
    setRelationOffset(0);
    setRelationsLoading(value !== "");
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === "") {
        next.delete("schema");
      } else {
        next.set("schema", value);
      }
      next.delete("object");
      return next;
    });
    setRegisteredIndex(null);
    setIndexSchema(null);
    setIndexError(null);
  }

  function chooseObject(value: string) {
    setDetail(null);
    setDetailLoading(true);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set("object", value);
      return next;
    });
  }

  async function registerObject() {
    if (!selected || !schemaName || !pendingObject) {
      return;
    }
    setRegistering(true);
    setRegisterError(null);
    try {
      const created = parseRegisteredResource(
        await callApi({
          path: "/api/v1/data-resources",
          method: "POST",
          body: {
            source_id: selected.id,
            schema_name: schemaName,
            object_name: pendingObject,
          },
        }),
      );
      setPendingObject(null);
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set("section", "registered");
          next.set("resource", String(created.id));
          next.delete("column");
          return next;
        },
        { state: { resourceNotice: "registeredNotice" } },
      );
    } catch (caught) {
      if (!isAbortError(caught)) {
        setRegisterError(asApiError(caught));
      }
    } finally {
      setRegistering(false);
    }
  }

  if (section === "registered") {
    return (
      <section className="panel">
        <ResourceNav params={params} section={section} />
        <RegisteredResources />
      </section>
    );
  }
  if (!canDiscover) {
    return (
      <section className="panel">
        <ResourceNav params={params} section={section} />
        <p className="alert" role="alert">
          {text("discoverPermission")}
        </p>
      </section>
    );
  }
  if (!canList) {
    return (
      <section className="panel">
        <ResourceNav params={params} section={section} />
        <p className="alert" role="alert">
          {text("sourcesPermission")}
        </p>
      </section>
    );
  }

  const activeSources = sources?.filter((source) => source.isActive) ?? [];
  const registrationReady = canManage && indexSchema === schemaName && registeredIndex !== null;

  return (
    <section className="panel">
      <ResourceNav params={params} section={section} />
      <div className="toolbar">
        <div>
          <p>{text("discoveryIntro")}</p>
        </div>
        <IconButton
          label={text("refresh")}
          onClick={() => {
            setSourcesLoading(true);
            setSourcesError(null);
            setSourceReload((current) => current + 1);
          }}
        >
          <RefreshCw aria-hidden="true" size={18} />
        </IconButton>
      </div>
      {sourcesError ? (
        <p className="alert" role="alert">
          {describeError(sourcesError)}
        </p>
      ) : null}
      {sourcesLoading ? <p role="status">{text("connectionsLoading")}</p> : null}
      {!sourcesLoading && sources && activeSources.length === 0 ? (
        <p className="pending">{text("noActiveConnections")}</p>
      ) : null}
      {sources ? (
        <label className="field" htmlFor="resource-source">
          {text("chooseConnection")}
          <select
            id="resource-source"
            value={selected ? String(selected.id) : ""}
            onChange={(event) => chooseSource(event.target.value)}
          >
            <option value="">{text("chooseConnection")}</option>
            {activeSources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {selected && !selected.isActive ? (
        <p className="alert" role="alert">
          {text("sourceInactive")}
        </p>
      ) : null}
      {sourceId !== null && sources && !selected ? (
        <p className="alert" role="alert">
          {text("sourceNotFound")}
        </p>
      ) : null}

      {selected?.isActive ? (
        <>
          {schemasError ? (
            <p className="alert" role="alert">
              {describeError(schemasError)}
            </p>
          ) : null}
          {(schemasLoading || schemas === null) && !schemasError ? (
            <p role="status">{text("schemasLoading")}</p>
          ) : null}
          {schemas ? (
            <div className="toolbar">
              <label className="field" htmlFor="resource-schema">
                {text("chooseSchema")}
                <select
                  id="resource-schema"
                  value={schemaName ?? ""}
                  onChange={(event) => chooseSchema(event.target.value)}
                >
                  <option value="">{text("chooseSchema")}</option>
                  {schemas.items.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <IconButton
                label={text("refresh")}
                onClick={() => {
                  setSchemasLoading(true);
                  setSchemasError(null);
                  setSchemaReload((current) => current + 1);
                }}
              >
                <RefreshCw aria-hidden="true" size={18} />
              </IconButton>
            </div>
          ) : null}
          {!schemasLoading && schemas && schemas.total === 0 ? (
            <p className="pending">{text("visibleSchemasEmpty")}</p>
          ) : null}
          {schemas && schemas.total > schemas.limit ? (
            <Pager
              offset={schemas.offset}
              limit={schemas.limit}
              total={schemas.total}
              onPrevious={() => {
                setSchemasLoading(true);
                setSchemaOffset((current) => Math.max(0, current - DISCOVERY_PAGE_SIZE));
              }}
              onNext={() => {
                setSchemasLoading(true);
                setSchemaOffset((current) => current + DISCOVERY_PAGE_SIZE);
              }}
            />
          ) : null}
        </>
      ) : null}

      {selected?.isActive && schemaName && !objectName ? (
        <section className="panel">
          <div className="toolbar">
            <h2>{text("relationsTitle")}</h2>
            <IconButton
              label={text("refresh")}
              onClick={() => {
                setRelationsLoading(true);
                setRelationsError(null);
                setRelationReload((current) => current + 1);
              }}
            >
              <RefreshCw aria-hidden="true" size={18} />
            </IconButton>
          </div>
          {relationsError ? (
            <p className="alert" role="alert">
              {describeError(relationsError)}
            </p>
          ) : null}
          {(relationsLoading || relations === null) && !relationsError ? (
            <p role="status">{text("relationsLoading")}</p>
          ) : null}
          {!relationsLoading && relations && relations.total === 0 ? (
            <p className="pending">{text("relationsEmpty")}</p>
          ) : null}
          {canManage && indexError ? (
            <p className="alert" role="alert">
              {describeResourceError(indexError)}
            </p>
          ) : null}
          {!canManage && relations && relations.items.length > 0 ? (
            <p className="hint">{text("registerPermission")}</p>
          ) : null}
          {!relationsLoading && relations && relations.items.length > 0 ? (
            <div className="table-wrap">
              <table>
                <caption className="sr-only">{text("relationsTitle")}</caption>
                <thead>
                  <tr>
                    <th scope="col">{text("name")}</th>
                    <th scope="col">{text("schemaName")}</th>
                    <th scope="col">{text("objectType")}</th>
                    {canManage ? <th scope="col">{text("registrationStatus")}</th> : null}
                    <th scope="col">{text("inspectStructure")}</th>
                  </tr>
                </thead>
                <tbody>
                  {relations.items.map((relation) => {
                    const label = objectTypeLabel(relation.objectType);
                    const registeredId = lookupRegistration(
                      registrationReady,
                      registeredIndex,
                      relation.schemaName,
                      relation.objectName,
                    );
                    return (
                      <tr key={`${relation.schemaName}.${relation.objectName}`}>
                        <th scope="row">{relation.objectName}</th>
                        <td>{relation.schemaName}</td>
                        <td>{label ? text(label) : relation.objectType}</td>
                        {canManage ? (
                          <td>
                            {registeredId !== null ? (
                              <>
                                <span className="badge active">{text("alreadyRegistered")}</span>{" "}
                                <IconLink label={text("viewRegistered")} to={registeredLink(params, registeredId)}>
                                  <Eye aria-hidden="true" size={18} />
                                </IconLink>
                              </>
                            ) : registrationReady ? (
                              <>
                                <span className="badge">{text("notRegistered")}</span>{" "}
                                <IconButton
                                  label={text("registerResource")}
                                  onClick={() => {
                                    setRegisterError(null);
                                    setPendingObject(relation.objectName);
                                  }}
                                >
                                  <Plus aria-hidden="true" size={18} />
                                </IconButton>
                              </>
                            ) : (
                              text("registrationLoading")
                            )}
                          </td>
                        ) : null}
                        <td>
                          <IconButton label={text("inspectStructure")} onClick={() => chooseObject(relation.objectName)}>
                            <Eye aria-hidden="true" size={18} />
                          </IconButton>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
          {relations && relations.total > relations.limit ? (
            <Pager
              offset={relations.offset}
              limit={relations.limit}
              total={relations.total}
              onPrevious={() => {
                setRelationsLoading(true);
                setRelationOffset((current) => Math.max(0, current - DISCOVERY_PAGE_SIZE));
              }}
              onNext={() => {
                setRelationsLoading(true);
                setRelationOffset((current) => current + DISCOVERY_PAGE_SIZE);
              }}
            />
          ) : null}
        </section>
      ) : null}

      {registerError ? (
        <p className="alert" role="alert">
          {describeResourceError(registerError)}
        </p>
      ) : null}
      {pendingObject ? (
        <ConfirmDialog
          title={text("registerTitle")}
          description={text("registerBody")}
          confirmLabel={text("confirmRegister")}
          pending={registering}
          onCancel={() => setPendingObject(null)}
          onConfirm={() => void registerObject()}
        />
      ) : null}
      {selected?.isActive && schemaName && objectName ? (
        <section className="panel">
          <div className="toolbar">
            <div>
              <h2>{text("structureTitle")}</h2>
              <p>
                {schemaName}.{objectName}
              </p>
            </div>
            <div className="actions">
              <RegisterAction
                canManage={canManage}
                ready={registrationReady}
                registeredId={lookupRegistration(registrationReady, registeredIndex, schemaName, objectName)}
                params={params}
                onRegister={() => {
                  setRegisterError(null);
                  setPendingObject(objectName);
                }}
              />
              <button type="button" className="button secondary" onClick={() => chooseSchema(schemaName)}>
                {text("backToRelations")}
              </button>
            </div>
          </div>
          {detailError ? (
            <div className="panel">
              <p className="alert" role="alert">
                {describeError(detailError)}
              </p>
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  setDetailLoading(true);
                  setDetailError(null);
                  setDetailReload((current) => current + 1);
                }}
              >
                {text("retry")}
              </button>
            </div>
          ) : null}
          {detailLoading ? <p role="status">{text("structureLoading")}</p> : null}
          {detail ? <Structure detail={detail} /> : null}
        </section>
      ) : null}
    </section>
  );
}

function Structure({ detail }: { detail: RelationDetail }) {
  const label = objectTypeLabel(detail.objectType);
  return (
    <>
      <p>
        {text("schemaName")}: {detail.schemaName}. {label ? text(label) : detail.objectType}.
      </p>
      <h3>{text("columnsTitle")}</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">{text("ordinal")}</th>
              <th scope="col">{text("name")}</th>
              <th scope="col">{text("dataType")}</th>
              <th scope="col">{text("nullable")}</th>
            </tr>
          </thead>
          <tbody>
            {detail.columns.map((column) => (
              <tr key={column.name}>
                <td>{column.ordinal}</td>
                <th scope="row">{column.name}</th>
                <td>{column.dataType}</td>
                <td>{column.nullable ? text("yes") : text("no")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>{text("primaryKey")}</h3>
      {detail.primaryKey ? (
        <p>
          {detail.primaryKey.name}: {detail.primaryKey.columns.join(", ")}
        </p>
      ) : (
        <p className="pending">{text("noPrimaryKey")}</p>
      )}
      <h3>{text("foreignKeys")}</h3>
      {detail.foreignKeys.length === 0 ? <p className="pending">{text("noForeignKeys")}</p> : null}
      {detail.foreignKeys.length > 0 ? (
        <ul>
          {detail.foreignKeys.map((key) => (
            <li key={key.name}>
              {key.name}: {key.columns.join(", ")} → {key.referencedSchema}.{key.referencedTable} (
              {key.referencedColumns.join(", ")})
            </li>
          ))}
        </ul>
      ) : null}
      <h3>{text("geometries")}</h3>
      {detail.geometries.length === 0 ? <p className="pending">{text("noGeometry")}</p> : null}
      {detail.geometries.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">{text("name")}</th>
                <th scope="col">{text("storage")}</th>
                <th scope="col">{text("geometryType")}</th>
                <th scope="col">{text("srid")}</th>
                <th scope="col">{text("dimensions")}</th>
              </tr>
            </thead>
            <tbody>
              {detail.geometries.map((geometry) => (
                <tr key={geometry.name}>
                  <th scope="row">{geometry.name}</th>
                  <td>{geometry.storage}</td>
                  <td>{geometry.geometryType ?? text("unspecified")}</td>
                  <td>{geometry.srid ?? text("unspecified")}</td>
                  <td>{geometry.dimensions ?? text("unspecified")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}

function Pager({
  offset,
  limit,
  total,
  onPrevious,
  onNext,
}: {
  offset: number;
  limit: number;
  total: number;
  onPrevious: () => void;
  onNext: () => void;
}) {
  return (
    <div className="toolbar">
      <p>{pageRange(offset, limit, total)}</p>
      <div className="actions">
        <button type="button" className="button secondary" disabled={offset === 0} onClick={onPrevious}>
          {text("previousPage")}
        </button>
        <button
          type="button"
          className="button secondary"
          disabled={offset + limit >= total}
          onClick={onNext}
        >
          {text("nextPage")}
        </button>
      </div>
    </div>
  );
}

function ResourceNav({
  params,
  section,
}: {
  params: URLSearchParams;
  section: "discover" | "registered";
}) {
  return (
    <>
      <h1>{text("resourcesTitle")}</h1>
      <nav className="section-nav" aria-label={text("resourceSections")}>
        <Link
          className={section === "discover" ? "nav-link active" : "nav-link"}
          to={sectionHref(params, "discover")}
          aria-current={section === "discover" ? "page" : undefined}
        >
          {text("discoverSection")}
        </Link>
        <Link
          className={section === "registered" ? "nav-link active" : "nav-link"}
          to={sectionHref(params, "registered")}
          aria-current={section === "registered" ? "page" : undefined}
        >
          {text("registeredSection")}
        </Link>
      </nav>
    </>
  );
}

function RegisterAction({
  canManage,
  ready,
  registeredId,
  params,
  onRegister,
}: {
  canManage: boolean;
  ready: boolean;
  registeredId: number | null;
  params: URLSearchParams;
  onRegister: () => void;
}) {
  if (!canManage) {
    return <p className="hint">{text("registerPermission")}</p>;
  }
  if (!ready) {
    return <p role="status">{text("registrationLoading")}</p>;
  }
  if (registeredId !== null) {
    return <Link to={registeredLink(params, registeredId)}>{text("viewRegistered")}</Link>;
  }
  return (
    <button type="button" className="button" onClick={onRegister}>
      {text("registerResource")}
    </button>
  );
}

function lookupRegistration(
  ready: boolean,
  index: Map<string, number> | null,
  schemaName: string,
  objectName: string,
): number | null {
  if (!ready || !index) {
    return null;
  }
  return index.get(registrationKey(schemaName, objectName)) ?? null;
}

function sectionHref(params: URLSearchParams, section: "discover" | "registered"): string {
  const next = new URLSearchParams(params);
  if (section === "discover") {
    next.delete("section");
  } else {
    next.set("section", "registered");
  }
  const query = next.toString();
  return query ? `/admin/recursos?${query}` : "/admin/recursos";
}

function registeredLink(params: URLSearchParams, resourceId: number): string {
  const next = new URLSearchParams(params);
  next.set("section", "registered");
  next.set("resource", String(resourceId));
  next.delete("column");
  const query = next.toString();
  return `/admin/recursos?${query}`;
}

function positiveId(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) {
    return null;
  }
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function identifier(value: string | null): string | null {
  if (!value || !IDENTIFIER.test(value)) {
    return null;
  }
  return value;
}

import { Eye, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { IconButton, IconLink } from "../../components/IconButton.tsx";
import { StatusBadge } from "../../components/StatusBadge.tsx";
import { pageRange } from "../../i18n/format.ts";
import { text } from "../../i18n/messages.ts";
import { ApiError, asApiError, isAbortError } from "../../services/api/errors.ts";
import { describeUserError } from "../auth/error-text.ts";
import { useAuth } from "../auth/auth-state.ts";
import { parseUserPage, usersPath, type UserPage } from "./api.ts";

export function UsersPage() {
  const { callApi } = useAuth();
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState("");
  const [applied, setApplied] = useState("");
  const [page, setPage] = useState<UserPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(
    async (nextOffset: number, nextQuery: string, signal: AbortSignal) => {
      try {
        const payload = await callApi({ path: usersPath(nextOffset, nextQuery), signal });
        if (signal.aborted) {
          return;
        }
        setPage(parseUserPage(payload));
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
        setError(apiError);
        setLoading(false);
      }
    },
    [callApi],
  );

  useEffect(() => {
    const controller = new AbortController();
    // oxlint-disable-next-line react/set-state-in-effect
    void load(offset, applied, controller.signal);
    return () => controller.abort();
  }, [applied, load, offset]);

  return (
    <section className="panel">
      <div className="toolbar">
        <h1>{text("usersTitle")}</h1>
      </div>
      <form
        className="filter-bar"
        onSubmit={(event) => {
          event.preventDefault();
          setOffset(0);
          setApplied(query.trim());
        }}
      >
        <label className="field" htmlFor="user-query">
          {text("userSearch")}
          <input id="user-query" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <IconButton type="submit" label={text("userSearch")}>
          <Search aria-hidden="true" size={18} />
        </IconButton>
      </form>
      {error ? (
        <p className="alert" role="alert">
          {describeUserError(error)}
        </p>
      ) : null}
      {loading ? <p>{text("usersLoading")}</p> : null}
      {!loading && page && page.items.length === 0 ? <p>{text("usersEmpty")}</p> : null}
      {page && page.items.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{text("displayName")}</th>
                <th>{text("userEmail")}</th>
                <th>{text("datasetStatus")}</th>
                <th>{text("actionsColumn")}</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((user) => (
                <tr key={user.id}>
                  <th scope="row">{user.displayName ?? user.subject}</th>
                  <td>{user.email ?? "—"}</td>
                  <td>
                    <StatusBadge tone={user.isActive ? "ok" : "muted"}>
                      {user.isActive ? text("userActive") : text("userInactive")}
                    </StatusBadge>
                  </td>
                  <td>
                    <IconLink label={text("userDetail")} to={`/admin/usuarios/${user.id}`}>
                      <Eye aria-hidden="true" size={18} />
                    </IconLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {page && page.total > page.limit ? (
        <div className="toolbar">
          <p>{pageRange(page.offset, page.items.length, page.total)}</p>
          <div className="row-actions">
            <button
              type="button"
              className="button secondary"
              disabled={page.offset === 0}
              onClick={() => setOffset(Math.max(0, page.offset - page.limit))}
            >
              {text("previousPage")}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={page.offset + page.items.length >= page.total}
              onClick={() => setOffset(page.offset + page.limit)}
            >
              {text("nextPage")}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

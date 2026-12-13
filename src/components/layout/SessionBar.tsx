import { Link } from "react-router";
import { text } from "../../i18n/messages.ts";
import { useAuth } from "../../features/auth/auth-state.ts";
import { describeError } from "../../features/auth/error-text.ts";
import { loginRoute } from "../../features/auth/paths.ts";

export function SessionBar() {
  const { user, status, error, logout, logoutPending } = useAuth();
  if (status === "loading" || status === "error") {
    return null;
  }
  if (!user || status !== "authenticated") {
    return (
      <div className="session-bar">
        <Link to={loginRoute} className="button">
          {text("login")}
        </Link>
      </div>
    );
  }
  return (
    <div className="session-bar">
      <p>
        {text("signedInAs")} <strong className="session-subject">{user.subject}</strong>
      </p>
      {error ? <p role="alert">{describeError(error)}</p> : null}
      <button
        type="button"
        className="button secondary"
        onClick={() => logout()}
        disabled={logoutPending}
      >
        {logoutPending ? text("loggingOut") : text("logout")}
      </button>
    </div>
  );
}

import { text } from "../../i18n/messages.ts";
import { useAuth } from "../../features/auth/auth-state.ts";
import { describeError } from "../../features/auth/error-text.ts";

export function SessionBar() {
  const { user, status, error, logout, logoutPending } = useAuth();
  if (!user || status !== "authenticated") {
    return null;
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

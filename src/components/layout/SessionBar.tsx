import { LogOut } from "lucide-react";
import { Link } from "react-router";
import { text } from "../../i18n/messages.ts";
import { accountLabel } from "../../features/auth/account-label.ts";
import { useAuth } from "../../features/auth/auth-state.ts";
import { describeError } from "../../features/auth/error-text.ts";
import { loginRoute } from "../../features/auth/paths.ts";
import { IconButton } from "../IconButton.tsx";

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
      <p className="session-identity">
        {text("signedInAs")} <strong>{accountLabel(user)}</strong>
      </p>
      {error ? <p role="alert">{describeError(error)}</p> : null}
      <IconButton label={text("logout")} onClick={() => logout()} disabled={logoutPending}>
        <LogOut aria-hidden="true" size={18} />
      </IconButton>
    </div>
  );
}

import { LogOut, Settings } from "lucide-react";
import { useState } from "react";
import { text } from "../../i18n/messages.ts";
import { accountLabel } from "../../features/auth/account-label.ts";
import { useAuth } from "../../features/auth/auth-state.ts";
import { describeError } from "../../features/auth/error-text.ts";
import { canOpenWorkspace } from "../../features/auth/permissions.ts";
import { ConfirmDialog } from "../ConfirmDialog.tsx";
import { IconButton, IconLink } from "../IconButton.tsx";

export function SessionBar() {
  const { user, status, error, login, logout, logoutPending, permissions } = useAuth();
  const [confirmLogout, setConfirmLogout] = useState(false);
  if (status === "loading" || status === "error") {
    return null;
  }
  if (!user || status !== "authenticated") {
    return (
      <div className="session-bar">
        <button type="button" className="button" onClick={login}>
          {text("login")}
        </button>
      </div>
    );
  }
  return (
    <div className="session-bar">
      <p className="session-identity">
        {text("signedInAs")} <strong>{accountLabel(user)}</strong>
      </p>
      {error ? <p role="alert">{describeError(error)}</p> : null}
      {canOpenWorkspace(permissions) ? (
        <IconLink label={text("administration")} to="/admin">
          <Settings aria-hidden="true" size={18} />
        </IconLink>
      ) : null}
      <IconButton label={text("logout")} onClick={() => setConfirmLogout(true)} disabled={logoutPending}>
        <LogOut aria-hidden="true" size={18} />
      </IconButton>
      {confirmLogout ? (
        <ConfirmDialog
          title={text("logout")}
          description={text("logoutBody")}
          confirmLabel={text("logout")}
          pending={logoutPending}
          onCancel={() => setConfirmLogout(false)}
          onConfirm={() => {
            void logout().finally(() => setConfirmLogout(false));
          }}
        />
      ) : null}
    </div>
  );
}

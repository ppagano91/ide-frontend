import { NavLink, Navigate, Outlet, useLocation } from "react-router";
import { StatusView } from "../StatusView.tsx";
import { text } from "../../i18n/messages.ts";
import { describeError } from "../../features/auth/error-text.ts";
import { useAuth } from "../../features/auth/auth-state.ts";
import { loginRoute, loginRouteFor } from "../../features/auth/paths.ts";
import { ThemeControl } from "../ThemeControl.tsx";
import { SessionBar } from "./SessionBar.tsx";

export function PublicLayout() {
  const auth = useAuth();
  const location = useLocation();
  const failureTarget = loginRouteFor(location.search);
  if (failureTarget !== loginRoute) {
    return <Navigate to={failureTarget} replace />;
  }
  if (auth.status === "loading") {
    return <StatusView />;
  }
  if (auth.status === "error") {
    return <StatusView error={auth.error} onRetry={() => void auth.refresh()} />;
  }
  return (
    <div className="shell">
      <a className="skip" href="#contenido">
        {text("skipToContent")}
      </a>
      <header className="topbar">
        <NavLink to="/" className="brand">
          <span className="eyebrow">{text("productName")}</span>
          <span className="brand-title">{text("appTitle")}</span>
        </NavLink>
        <div className="header-tools">
          <ThemeControl />
          <SessionBar />
        </div>
      </header>
      <main id="contenido" className="content public-content">
        {auth.sessionEnded ? (
          <p className="alert" role="status">
            {text("sessionEnded")}
          </p>
        ) : null}
        {auth.status !== "authenticated" && auth.error && !auth.sessionEnded ? (
          <p className="alert" role="alert">
            {describeError(auth.error)}
          </p>
        ) : null}
        <Outlet />
      </main>
    </div>
  );
}

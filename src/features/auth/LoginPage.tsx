import { Navigate, useSearchParams } from "react-router";
import { StatusView } from "../../components/StatusView.tsx";
import { ThemeControl } from "../../components/ThemeControl.tsx";
import { text } from "../../i18n/messages.ts";
import { useAuth } from "./auth-state.ts";
import { describeError } from "./error-text.ts";

export function LoginPage() {
  const auth = useAuth();
  const [params] = useSearchParams();
  if (auth.status === "loading") {
    return <StatusView />;
  }
  if (auth.status === "authenticated") {
    return <Navigate to="/" replace />;
  }
  if (auth.status === "error") {
    return <StatusView error={auth.error} onRetry={() => void auth.refresh()} />;
  }
  const loginFailed = params.get("error") === "login_failed";
  return (
    <main className="gate">
      <div className="gate-stack">
        <ThemeControl />
        <section className="card">
        <p className="eyebrow">{text("productName")}</p>
        <h1>{text("loginTitle")}</h1>
        <p>{text("loginIntro")}</p>
        {auth.error ? <p role="alert">{describeError(auth.error)}</p> : null}
        {loginFailed ? <p role="alert">{text("loginFailed")}</p> : null}
        <button type="button" className="button" onClick={auth.login}>
          {text("login")}
        </button>
        </section>
      </div>
    </main>
  );
}

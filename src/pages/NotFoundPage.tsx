import { Link } from "react-router";
import { ThemeControl } from "../components/ThemeControl.tsx";
import { text } from "../i18n/messages.ts";
import { loginRoute } from "../features/auth/paths.ts";

export function NotFoundPage() {
  return (
    <main className="gate">
      <div className="gate-stack">
        <ThemeControl />
        <section className="card">
        <p className="eyebrow">{text("productName")}</p>
        <h1>{text("notFoundTitle")}</h1>
        <p>{text("notFoundBody")}</p>
        <p className="actions">
          <Link to="/" className="button">
            {text("goHome")}
          </Link>
          <Link to={loginRoute} className="button secondary">
            {text("goLogin")}
          </Link>
        </p>
        </section>
      </div>
    </main>
  );
}

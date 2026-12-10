import { Link } from "react-router";
import { text } from "../i18n/messages.ts";

export function ForbiddenPage() {
  return (
    <section className="panel">
      <h1>{text("forbiddenTitle")}</h1>
      <p className="alert" role="alert">
        {text("forbiddenBody")}
      </p>
      <Link to="/">{text("goHome")}</Link>
    </section>
  );
}

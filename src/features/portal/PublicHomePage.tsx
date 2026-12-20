import { text } from "../../i18n/messages.ts";

export function PublicHomePage() {
  return (
    <section className="panel">
      <h1>{text("publicTitle")}</h1>
    </section>
  );
}

import { text } from "../i18n/messages.ts";

export function PendingSection({ title }: { title: string }) {
  return (
    <section className="panel">
      <h1>{title}</h1>
      <p className="pending">{text("sectionPending")}</p>
    </section>
  );
}

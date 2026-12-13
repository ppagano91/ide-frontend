import { ThemeControl } from "./ThemeControl.tsx";
import { text } from "../i18n/messages.ts";
import { describeError } from "../features/auth/error-text.ts";
import type { ApiError } from "../services/api/errors.ts";

export function StatusView({
  error = null,
  onRetry,
}: {
  error?: ApiError | null;
  onRetry?: () => void;
}) {
  if (!error) {
    return (
      <main className="gate">
        <div className="gate-stack">
          <ThemeControl />
          <p role="status">{text("checkingSession")}</p>
        </div>
      </main>
    );
  }
  return (
    <main className="gate">
      <div className="gate-stack">
        <ThemeControl />
        <section className="card">
        <h1>{text("statusErrorTitle")}</h1>
        <p role="alert">{describeError(error)}</p>
        {onRetry ? (
          <button type="button" className="button" onClick={onRetry}>
            {text("retry")}
          </button>
        ) : null}
        </section>
      </div>
    </main>
  );
}

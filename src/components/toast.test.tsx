import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { messages } from "../i18n/messages.ts";
import { ToastProvider } from "./ToastProvider.tsx";
import { SUCCESS_TOAST_MS, useToasts } from "./toast-context.ts";

function Harness({ tone, message }: { tone: "success" | "error"; message: string }) {
  const toasts = useToasts();
  return (
    <button type="button" onClick={() => (tone === "success" ? toasts.success(message) : toasts.error(message))}>
      Avisar
    </button>
  );
}

function renderToast(tone: "success" | "error", message: string) {
  return render(
    <ToastProvider successMs={30}>
      <Harness tone={tone} message={message} />
    </ToastProvider>,
  );
}

describe("toasts", () => {
  it("closes a success notice automatically and ignores a duplicate", async () => {
    const user = userEvent.setup();
    renderToast("success", "Listo");
    await user.click(screen.getByRole("button", { name: "Avisar" }));
    await user.click(screen.getByRole("button", { name: "Avisar" }));
    expect(screen.getAllByRole("status")).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
    expect(SUCCESS_TOAST_MS).toBe(5000);
  });

  it("keeps an error until it is closed and stacks it under another notice", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <Harness tone="success" message="Listo" />
        <Harness tone="error" message="No se pudo guardar" />
      </ToastProvider>,
    );
    const [success, error] = screen.getAllByRole("button", { name: "Avisar" });
    if (!success || !error) {
      throw new Error("Missing toast buttons.");
    }
    await user.click(success);
    await user.click(error);
    const viewport = document.querySelector(".toast-viewport");
    expect(viewport?.querySelectorAll(".toast")).toHaveLength(2);
    expect(screen.getByRole("status")).toHaveTextContent("Listo");
    expect(screen.getByRole("alert")).toHaveTextContent("No se pudo guardar");
    await user.click(within(screen.getByRole("alert")).getByRole("button", { name: messages.closeNotice }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { messages } from "../i18n/messages.ts";
import { ConfirmDialog } from "./ConfirmDialog.tsx";

describe("confirm dialog", () => {
  it("traps focus, closes with Escape and does not confirm on cancel", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Origen</button>
        <ConfirmDialog
          title="Eliminar conexión"
          description="Se elimina la conexión."
          confirmLabel={messages.deleteConnection}
          pending={false}
          danger
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      </>,
    );
    const dialog = screen.getByRole("alertdialog", { name: "Eliminar conexión" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    const cancel = screen.getByRole("button", { name: messages.cancel });
    const confirm = screen.getByRole("button", { name: messages.deleteConnection });
    expect(cancel).toHaveFocus();
    expect(cancel.className).toContain("secondary");
    expect(confirm.className).toContain("danger");
    expect(confirm.parentElement).toHaveClass("actions");
    await user.tab();
    expect(confirm).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("shows the working state and ignores a second confirmation", async () => {
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(
      <ConfirmDialog
        title="Activar recurso"
        description="Activar vuelve a verificar la relación."
        confirmLabel={messages.activate}
        pending
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );
    const confirm = screen.getByRole("button", { name: messages.working });
    expect(confirm).toBeDisabled();
    await user.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("aligns confirmation actions to the right", () => {
    const stylesheet = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), "../styles/global.css"),
      "utf8",
    );
    expect(stylesheet).toContain(".modal .actions");
    expect(stylesheet).toContain("justify-content: flex-end");
  });
});

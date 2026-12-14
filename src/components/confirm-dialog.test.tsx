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
          confirmLabel={messages.confirmDelete}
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
    const confirm = screen.getByRole("button", { name: messages.confirmDelete });
    expect(cancel).toHaveFocus();
    expect(confirm.className).toContain("danger");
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
        confirmLabel={messages.confirmActivate}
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
});

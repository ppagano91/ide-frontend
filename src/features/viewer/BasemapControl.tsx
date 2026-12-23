import { Layers } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { IconButton } from "../../components/IconButton.tsx";
import { text } from "../../i18n/messages.ts";
import type { BasemapChoice } from "../../preferences/storage.ts";
import type { BasemapOption } from "./basemaps.ts";

export function BasemapControl({
  choice,
  options,
  onChange,
}: {
  choice: BasemapChoice;
  options: readonly BasemapOption[];
  onChange: (choice: BasemapChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const choices: { id: BasemapChoice; label: string }[] = [
    { id: "auto", label: text("basemapAuto") },
    ...options.map((option) => ({ id: option.id, label: text(option.label) })),
  ];

  return (
    <div className="basemap-control" ref={rootRef}>
      <IconButton
        className="basemap-button"
        label={text("basemapControl")}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
      >
        <Layers aria-hidden="true" size={18} />
      </IconButton>
      {open ? (
        <div className="basemap-menu" id={listId} role="listbox" aria-label={text("basemapControl")}>
          {choices.map((item) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={item.id === choice}
              className={item.id === choice ? "basemap-option is-selected" : "basemap-option"}
              onClick={() => {
                onChange(item.id);
                setOpen(false);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

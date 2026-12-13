import { Monitor, Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { text } from "../i18n/messages.ts";
import type { ThemeChoice } from "../preferences/storage.ts";
import { useTheme } from "../preferences/theme-state.ts";

const options: readonly { choice: ThemeChoice; label: string; icon: ReactNode }[] = [
  { choice: "light", label: text("themeLight"), icon: <Sun aria-hidden="true" size={18} /> },
  { choice: "dark", label: text("themeDark"), icon: <Moon aria-hidden="true" size={18} /> },
  { choice: "system", label: text("themeSystem"), icon: <Monitor aria-hidden="true" size={18} /> },
];

export function ThemeControl() {
  const { choice, setChoice } = useTheme();
  return (
    <fieldset className="theme-control">
      <legend className="sr-only">{text("themeLabel")}</legend>
      {options.map((option) => (
        <label
          key={option.choice}
          className={choice === option.choice ? "icon-button is-selected" : "icon-button"}
        >
          <input
            className="sr-only"
            type="radio"
            name="ide-theme"
            value={option.choice}
            checked={choice === option.choice}
            onChange={() => setChoice(option.choice)}
          />
          {option.icon}
          <span className="tooltip" role="tooltip">
            {option.label}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

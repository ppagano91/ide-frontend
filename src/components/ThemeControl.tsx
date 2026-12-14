import { Moon, Sun } from "lucide-react";
import { text } from "../i18n/messages.ts";
import { useTheme } from "../preferences/theme-state.ts";
import { IconButton } from "./IconButton.tsx";

export function ThemeControl() {
  const { choice, setChoice } = useTheme();
  const dark = choice === "dark";
  const label = text(dark ? "activateLight" : "activateDark");
  return (
    <IconButton label={label} onClick={() => setChoice(dark ? "light" : "dark")}>
      {dark ? <Sun aria-hidden="true" size={18} /> : <Moon aria-hidden="true" size={18} />}
    </IconButton>
  );
}

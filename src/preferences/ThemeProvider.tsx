import { useEffect, useState, type ReactNode } from "react";
import { writeThemeChoice, type ThemeChoice } from "./storage.ts";
import { applyTheme, currentThemeChoice, watchSystemTheme } from "./theme.ts";
import { ThemeContext } from "./theme-state.ts";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>(currentThemeChoice);

  useEffect(() => {
    applyTheme(choice);
    if (choice !== "system") {
      return;
    }
    return watchSystemTheme(() => applyTheme("system"));
  }, [choice]);

  const setChoice = (next: ThemeChoice) => {
    writeThemeChoice(next);
    setChoiceState(next);
  };

  return <ThemeContext value={{ choice, setChoice }}>{children}</ThemeContext>;
}

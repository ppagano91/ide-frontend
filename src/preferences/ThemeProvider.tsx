import { useEffect, useState, type ReactNode } from "react";
import { writeThemeChoice, type ThemeChoice } from "./storage.ts";
import { applyTheme, currentThemeChoice } from "./theme.ts";
import { ThemeContext } from "./theme-state.ts";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>(currentThemeChoice);

  useEffect(() => {
    applyTheme(choice);
  }, [choice]);

  const setChoice = (next: ThemeChoice) => {
    writeThemeChoice(next);
    setChoiceState(next);
  };

  return <ThemeContext value={{ choice, setChoice }}>{children}</ThemeContext>;
}

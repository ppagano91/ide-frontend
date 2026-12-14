import { readThemeChoice, type ThemeChoice } from "./storage.ts";

export function currentThemeChoice(): ThemeChoice {
  return readThemeChoice() ?? "light";
}

export function applyTheme(choice: ThemeChoice): void {
  document.documentElement.dataset.theme = choice;
}

import { readThemeChoice, type ThemeChoice } from "./storage.ts";

export type ResolvedTheme = "light" | "dark";

export function prefersDark(): boolean {
  if (typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

export function resolvedTheme(choice: ThemeChoice, dark: boolean): ResolvedTheme {
  if (choice === "system") {
    return dark ? "dark" : "light";
  }
  return choice;
}

export function currentThemeChoice(): ThemeChoice {
  return readThemeChoice() ?? "system";
}

export function applyTheme(choice: ThemeChoice): ResolvedTheme {
  const theme = resolvedTheme(choice, prefersDark());
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.themeChoice = choice;
  return theme;
}

export function watchSystemTheme(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") {
    return () => {};
  }
  try {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  } catch {
    return () => {};
  }
}

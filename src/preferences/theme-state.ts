import { createContext, use } from "react";
import type { ThemeChoice } from "./storage.ts";

export type ThemeControls = {
  choice: ThemeChoice;
  setChoice: (choice: ThemeChoice) => void;
};

export const ThemeContext = createContext<ThemeControls | null>(null);

export function useTheme(): ThemeControls {
  const theme = use(ThemeContext);
  if (!theme) {
    throw new Error("Theme controls are unavailable.");
  }
  return theme;
}

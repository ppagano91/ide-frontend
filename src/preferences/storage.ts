export const themeKey = "ide-theme";
export const sidebarKey = "ide-sidebar";

export type ThemeChoice = "light" | "dark" | "system";
export type SidebarChoice = "expanded" | "collapsed";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Visual preferences are optional when storage is unavailable.
  }
}

export function readThemeChoice(): ThemeChoice | null {
  const value = read(themeKey);
  if (value === "light" || value === "dark" || value === "system") {
    return value;
  }
  return null;
}

export function writeThemeChoice(choice: ThemeChoice): void {
  write(themeKey, choice);
}

export function readSidebarChoice(): SidebarChoice | null {
  const value = read(sidebarKey);
  if (value === "expanded" || value === "collapsed") {
    return value;
  }
  return null;
}

export function writeSidebarChoice(choice: SidebarChoice): void {
  write(sidebarKey, choice);
}

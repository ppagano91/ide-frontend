import type { ReactNode } from "react";
import { AuthProvider } from "../../features/auth/AuthProvider.tsx";
import { ThemeProvider } from "../../preferences/ThemeProvider.tsx";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <AuthProvider>{children}</AuthProvider>
    </ThemeProvider>
  );
}

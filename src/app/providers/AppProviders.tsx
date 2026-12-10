import type { ReactNode } from "react";
import { AuthProvider } from "../../features/auth/AuthProvider.tsx";

export function AppProviders({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

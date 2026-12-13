import { text } from "../../i18n/messages.ts";
import type { AuthUser } from "./types.ts";

export function accountLabel(user: Pick<AuthUser, "displayName" | "subject">): string {
  const name = user.displayName?.trim() ?? "";
  if (name === "" || name === user.subject) {
    return text("accountName");
  }
  return name;
}

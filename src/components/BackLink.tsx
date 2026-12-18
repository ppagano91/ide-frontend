import { ArrowLeft } from "lucide-react";
import { IconLink } from "./IconButton.tsx";
import { text } from "../i18n/messages.ts";

export function BackLink({ to }: { to: string }) {
  return (
    <IconLink label={text("back")} to={to}>
      <ArrowLeft aria-hidden="true" size={18} />
    </IconLink>
  );
}

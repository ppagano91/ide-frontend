import { lazy, Suspense } from "react";
import { text } from "../../i18n/messages.ts";

const ViewerPage = lazy(async () => {
  const module = await import("./ViewerPage.tsx");
  return { default: module.ViewerPage };
});

export function ViewerRoute() {
  return (
    <Suspense fallback={<p role="status">{text("viewerMapLoading")}</p>}>
      <ViewerPage />
    </Suspense>
  );
}

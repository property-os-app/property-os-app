import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { missingEnv } from "@/lib/env";
import { EnvErrorPage } from "@/app/EnvErrorPage";
import { setScrollbarWidthVar } from "@/lib/scrollbarWidth";

// The scrollbar width for the scroll lock of modals and drawers (see theme.css, base).
setScrollbarWidthVar();

const root = createRoot(document.getElementById("root")!);

if (missingEnv.length > 0) {
  root.render(
    <StrictMode>
      <EnvErrorPage missing={missingEnv} />
    </StrictMode>,
  );
} else {
  // Wake a sleeping API server (free hosting) while the user signs in; the result is ignored.
  void import("@/lib/serverWake").then(({ pingHealth }) => pingHealth());
  // Loaded only when env is complete, so Firebase never starts with an empty config.
  void import("@/app/providers").then(({ Providers }) => {
    root.render(
      <StrictMode>
        <Providers />
      </StrictMode>,
    );
  });
}

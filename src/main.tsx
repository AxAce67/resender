import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { AppRouter } from "./router";
import { AuthProvider } from "./lib/auth-provider";
import { ErrorBoundary } from "./ui/components/error-boundary";
import { isDemo } from "./lib/demo-mode";
import { lang, t } from "./lib/i18n";
import { watchInstall } from "./lib/install";
import { applyTheme, getTheme } from "./lib/theme";
import "./styles.css";

document.documentElement.lang = lang;
document.title = t.common.siteTitle;

// After a new version is released, an open page can't load the old files, so reload with the new version
window.addEventListener("vite:preloadError", () => {
  // Here the app is only fetched ahead of time, and reloading would clear what was typed
  if (/^\/(login|signup)$/.test(window.location.pathname)) return;
  const last = Number(sessionStorage.getItem("resender.reloaded"));
  if (Date.now() - last < 30_000) return;
  sessionStorage.setItem("resender.reloaded", String(Date.now()));
  window.location.reload();
});

const queryClient = new QueryClient();

function start() {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <BrowserRouter basename={isDemo ? "/demo" : undefined}>
              <AppRouter />
            </BrowserRouter>
          </AuthProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </React.StrictMode>
  );
}

if (!isDemo) {
  applyTheme(getTheme());
  watchInstall();
  start();
} else if (window.parent === window) {
  window.location.replace("/#demo");
} else {
  // No await here: the module loaded below imports from this one's chunk, so waiting for it would never end
  void import("./demo/backend")
    .then(({ connectDemo }) => connectDemo())
    .then((report) => {
      start();
      report();
    });
}

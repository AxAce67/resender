import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { AppRouter } from "./router";
import { AuthProvider } from "./lib/auth-context";
import { lang, t } from "./lib/i18n";
import { watchInstall } from "./lib/install";
import { applyTheme, getTheme } from "./lib/theme";
import "./styles.css";

document.documentElement.lang = lang;
document.title = t.common.siteTitle;
applyTheme(getTheme());
watchInstall();

// After a new version is released, an open page can't load the old files, so reload with the new version
window.addEventListener("vite:preloadError", () => window.location.reload());

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <AppRouter />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  </React.StrictMode>
);

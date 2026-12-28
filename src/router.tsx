import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "./ui/pages/login-page";
import { SignupPage } from "./ui/pages/signup-page";
import { ResetPasswordPage } from "./ui/pages/reset-password-page";
import { GuestGuard } from "./ui/components/guest-guard";
import { isDemo } from "./lib/demo-mode";
import { t } from "./lib/i18n";
import { hasStatusPage } from "./lib/status";

const loadApp = () => import("./ui/app-routes").then(({ AppRoutes }) => ({ default: AppRoutes }));
const AppRoutes = lazy(loadApp);
const LandingPage = lazy(() => import("./ui/pages/landing-page").then(({ LandingPage }) => ({ default: LandingPage })));
const StatusPage = lazy(() => import("./ui/pages/status-page").then(({ StatusPage }) => ({ default: StatusPage })));
const LegalPage = lazy(() => import("./ui/pages/legal-page").then(({ LegalPage }) => ({ default: LegalPage })));

// The public pages don't need the mail app. On the login page, fetch it while the person is typing
const isPublic = !isDemo && /^\/(login|signup|reset-password|terms|privacy|status)?$/.test(window.location.pathname);
if (!isPublic) void loadApp().catch(() => undefined);
else if (/^\/(login|signup)$/.test(window.location.pathname)) {
  const loadLater = () => setTimeout(() => void loadApp().catch(() => undefined), 1500);
  // The language file is loaded before this runs, often until after the load event
  if (document.readyState === "complete") loadLater();
  else window.addEventListener("load", loadLater);
}

export function AppRouter() {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-muted">{t.common.loading}</p>}>
      <Routes>
        <Route path="/" element={isDemo ? <Navigate to="/inbox" replace /> : <LandingPage />} />

        <Route element={<GuestGuard />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
        </Route>

        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/terms" element={<LegalPage name="terms" />} />
        <Route path="/privacy" element={<LegalPage name="privacy" />} />
        {hasStatusPage && <Route path="/status" element={<StatusPage />} />}
        <Route path="*" element={<AppRoutes />} />
      </Routes>
    </Suspense>
  );
}

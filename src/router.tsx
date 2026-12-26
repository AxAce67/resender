import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { MainLayout } from "./ui/layouts/main-layout";
import { LoginPage } from "./ui/pages/login-page";
import { SignupPage } from "./ui/pages/signup-page";
import { ResetPasswordPage } from "./ui/pages/reset-password-page";
import { VerifyEmailPage } from "./ui/pages/verify-email-page";
import { MailboxPage } from "./ui/pages/mailbox-page";
import { DraftsPage } from "./ui/pages/drafts-page";
import { SettingsPage } from "./ui/pages/settings-page";
import { SearchPage } from "./ui/pages/search-page";
import { NewMailboxPage } from "./ui/pages/new-mailbox-page";
import { AuthGuard } from "./ui/components/auth-guard";
import { GuestGuard } from "./ui/components/guest-guard";
import { LandingPage } from "./ui/pages/landing-page";
import { isDemo } from "./lib/demo-mode";
import { t } from "./lib/i18n";

const ComposePage = lazy(() => import("./ui/pages/compose-page").then(({ ComposePage }) => ({ default: ComposePage })));

const LegalPage = lazy(() => import("./ui/pages/legal-page").then(({ LegalPage }) => ({ default: LegalPage })));
const legalPage = (name: "terms" | "privacy") => (
  <Suspense fallback={<p className="p-6 text-sm text-muted">{t.common.loading}</p>}>
    <LegalPage name={name} />
  </Suspense>
);

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={isDemo ? <Navigate to="/inbox" replace /> : <LandingPage />} />

      <Route element={<GuestGuard />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
      </Route>

      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/terms" element={legalPage("terms")} />
      <Route path="/privacy" element={legalPage("privacy")} />

      <Route element={<AuthGuard />}>
        <Route path="/mailboxes/new" element={<NewMailboxPage />} />
        <Route element={<MainLayout />}>
          <Route path="/inbox" element={<MailboxPage folder="inbox" />} />
          <Route path="/starred" element={<MailboxPage folder="starred" />} />
          <Route path="/spam" element={<MailboxPage folder="spam" />} />
          <Route path="/snoozed" element={<MailboxPage folder="snoozed" />} />
          <Route path="/drafts" element={<DraftsPage />} />
          <Route path="/sent" element={<MailboxPage folder="sent" />} />
          <Route path="/archive" element={<MailboxPage folder="archive" />} />
          <Route path="/trash" element={<MailboxPage folder="trash" />} />
          <Route path="/label/:id" element={<MailboxPage />} />
          <Route
            path="/compose"
            element={
              <Suspense fallback={<p className="p-6 text-sm text-muted">{t.common.loading}</p>}>
                <ComposePage />
              </Suspense>
            }
          />
          <Route path="/settings/:section?" element={<SettingsPage />} />
          <Route path="/search" element={<SearchPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

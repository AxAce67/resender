import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { t } from "../lib/i18n";
import { AuthGuard } from "./components/auth-guard";
import { MainLayout } from "./layouts/main-layout";
import { DraftsPage } from "./pages/drafts-page";
import { MailboxPage } from "./pages/mailbox-page";
import { NewMailboxPage } from "./pages/new-mailbox-page";
import { SearchPage } from "./pages/search-page";
import { SettingsPage } from "./pages/settings-page";

const ComposePage = lazy(() => import("./pages/compose-page").then(({ ComposePage }) => ({ default: ComposePage })));

/** Everything behind the login */
export function AppRoutes() {
  return (
    <Routes>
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

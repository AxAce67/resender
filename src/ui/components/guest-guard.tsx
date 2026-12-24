import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { t } from "../../lib/i18n";

export function GuestGuard() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <div className="p-6 text-sm text-muted">{t.common.loading}</div>;
  }

  if (user) {
    return <Navigate to="/inbox" replace />;
  }

  return <Outlet />;
}

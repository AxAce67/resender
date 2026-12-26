import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { t } from "../../lib/i18n";

export function GuestGuard() {
  const { user, isLoading, isOffline, needsCode } = useAuth();
  const { pathname } = useLocation();

  if (isLoading) {
    return (
      <div role="status" className="p-6 text-sm text-muted">
        {isOffline ? t.errors.reconnecting : t.common.loading}
      </div>
    );
  }

  if (user) {
    return <Navigate to="/inbox" replace />;
  }

  if (needsCode && pathname !== "/login") {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}

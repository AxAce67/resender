import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";
import { t } from "../../lib/i18n";

export function GuestGuard() {
  const { user, isLoading, isOffline } = useAuth();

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

  return <Outlet />;
}

import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Toaster } from "./toaster";
import { useAuth } from "../../lib/auth-context";
import { t } from "../../lib/i18n";

export function AuthGuard() {
  const { user, isLoading, isOffline } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div role="status" className="p-6 text-sm text-muted">
        {isOffline ? t.errors.reconnecting : t.common.loading}
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return (
    <>
      <Outlet />
      <Toaster />
    </>
  );
}

import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../lib/auth-context";

export function GuestGuard() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <div className="p-6 text-sm text-muted">読み込み中...</div>;
  }

  if (user) {
    return <Navigate to="/inbox" replace />;
  }

  return <Outlet />;
}

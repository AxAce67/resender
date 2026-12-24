import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Toaster } from "./toaster";
import { useAuth } from "../../lib/auth-context";

export function AuthGuard() {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <div className="p-6 text-sm text-muted">読み込み中...</div>;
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

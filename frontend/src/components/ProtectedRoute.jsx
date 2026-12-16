import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function ProtectedRoute() {
  const { user, loading, authError, reloadProfile } = useAuth();
  const location = useLocation();

  if (loading) {
    return <main className="page-state">Verificando sesión...</main>;
  }
  if (authError) {
    return (
      <main className="page-state">
        <p role="alert">{authError}</p>
        <button className="button button-secondary" onClick={reloadProfile}>
          Reintentar
        </button>
      </main>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

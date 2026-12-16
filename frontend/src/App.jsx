import { Navigate, Route, Routes } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import { useAuth } from "./context/AuthContext.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import MaestrasPage from "./pages/MaestrasPage.jsx";
import PedidosPage from "./pages/PedidosPage.jsx";
import PlaceholderPage from "./pages/PlaceholderPage.jsx";

function AppLayout() {
  const { role } = useAuth();

  return (
    <div className="app-shell">
      <Navbar />
      <main className="page-content">
        <Routes>
          <Route index element={<DashboardPage />} />
          <Route
            path="pedidos"
            element={<PedidosPage />}
          />
          {role === "Administrador" && (
            <>
              <Route
                path="maestras"
                element={<MaestrasPage />}
              />
              <Route
                path="reportes"
                element={
                  <PlaceholderPage
                    title="Reportes"
                    description="Aquí estarán disponibles los reportes de ventas."
                  />
                }
              />
            </>
          )}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/*" element={<AppLayout />} />
      </Route>
    </Routes>
  );
}

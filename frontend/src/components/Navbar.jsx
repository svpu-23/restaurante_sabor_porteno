import { NavLink, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";

export default function Navbar() {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setError("");
    setLoggingOut(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (logoutError) {
      setError(logoutError.message);
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="topbar">
      <NavLink className="brand" to="/">
        <span className="brand-mark" aria-hidden="true">SP</span>
        <span>Sabor Porteño</span>
      </NavLink>

      <nav className="main-nav" aria-label="Navegación principal">
        <NavLink to="/" end>Inicio</NavLink>
        <NavLink to="/pedidos">Pedidos</NavLink>
        {role === "Administrador" && (
          <>
            <NavLink to="/maestras">Maestras</NavLink>
            <NavLink to="/reportes">Reportes</NavLink>
          </>
        )}
      </nav>

      <div className="account">
        <div className="account-details">
          <span className="account-name">{user.username}</span>
          <span className="role-badge">{role}</span>
        </div>
        <button
          className="button button-logout"
          onClick={handleLogout}
          disabled={loggingOut}
        >
          {loggingOut ? "Cerrando..." : "Cerrar sesión"}
        </button>
      </div>
      {error && <p className="navbar-error" role="alert">{error}</p>}
    </header>
  );
}

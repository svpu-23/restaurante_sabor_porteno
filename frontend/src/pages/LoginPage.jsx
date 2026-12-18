import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

function extractErrorDetail(data) {
  if (!data) return "";
  if (typeof data === "string") {
    const clean = data.trim();
    return clean && !clean.startsWith("<") ? clean : "";
  }
  if (typeof data !== "object" || Array.isArray(data)) return "";
  if (typeof data.detail === "string" && data.detail.trim()) return data.detail.trim();
  if (typeof data.mensaje === "string" && data.mensaje.trim()) return data.mensaje.trim();
  if (Array.isArray(data.non_field_errors) && data.non_field_errors.length > 0) {
    return data.non_field_errors.join(" ");
  }
  return Object.entries(data)
    .map(([field, messages]) => {
      const text = Array.isArray(messages) ? messages.join(" ") : String(messages);
      return `${field}: ${text}`;
    })
    .join(" · ");
}

function formatLoginError(error) {
  const status = error?.status;
  const detail = extractErrorDetail(error?.data);

  if (!status) {
    return "No fue posible conectar con el servidor. Verifica que Django esté corriendo en http://127.0.0.1:8000.";
  }
  if (status === 400) {
    return detail
      ? `Error 400 (Validación): ${detail}`
      : "Error 400 (Validación): Ingresa un usuario y contraseña válidos.";
  }
  if (status === 401) {
    return detail
      ? `Error 401 (No autorizado): ${detail}`
      : "Error 401 (No autorizado): Usuario o contraseña incorrectos.";
  }
  if (status === 403) {
    return detail
      ? `Error 403 (Acceso denegado): ${detail}`
      : "Error 403 (Acceso denegado): Token CSRF inválido o cuenta sin permisos. Recarga la página e intenta nuevamente.";
  }
  if (status === 404) {
    return detail
      ? `Error 404 (No encontrado): ${detail}`
      : "Error 404 (No encontrado): No se encontró el servicio de autenticación en la API.";
  }
  if (status === 405) {
    return "Error 405: Método HTTP no permitido para iniciar sesión.";
  }
  if (status === 409) {
    return detail
      ? `Error 409 (Conflicto): ${detail}`
      : "Error 409 (Conflicto): No fue posible iniciar sesión por un conflicto en la solicitud.";
  }
  if (status === 503) {
    return "Error 503 (Base de datos): No hay conexión con la base de datos. Intenta en unos segundos.";
  }
  if (status >= 500) {
    return "Error 500 (Servidor): Ocurrió un error interno controlado al iniciar sesión.";
  }
  return error?.message || "No fue posible iniciar sesión.";
}

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return <main className="page-state">Verificando sesión...</main>;
  }
  if (user) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    const cleanUsername = username.trim();
    if (!cleanUsername || !password) {
      setError("Error 400 (Validación): Debes ingresar tu usuario y contraseña.");
      return;
    }

    setSubmitting(true);
    try {
      await login(cleanUsername, password);
      navigate(location.state?.from?.pathname || "/", { replace: true });
    } catch (loginError) {
      setError(formatLoginError(loginError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-heading">
          <span className="brand-mark brand-mark-large" aria-hidden="true">SP</span>
          <p className="eyebrow">Sistema de gestión</p>
          <h1>Bienvenido</h1>
          <p>Ingresa con tu cuenta del restaurante.</p>
        </div>
        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="username">Usuario</label>
          <input
            id="username"
            name="username"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
            autoFocus
          />
          <label htmlFor="password">Contraseña</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-primary" type="submit" disabled={submitting}>
            {submitting ? "Ingresando..." : "Iniciar sesión"}
          </button>
        </form>
      </section>
    </main>
  );
}
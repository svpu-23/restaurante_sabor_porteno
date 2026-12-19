import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

function splitApiError(apiError, knownFields = []) {
  const fieldErrors = apiError?.fieldErrors && typeof apiError.fieldErrors === "object"
    ? apiError.fieldErrors
    : {};
  const keys = Object.keys(fieldErrors);
  const hasMapped = keys.some((key) => knownFields.includes(key));
  const allMapped = keys.length > 0 && keys.every((key) => knownFields.includes(key));
  const summary = Object.entries(fieldErrors)
    .map(([campo, texto]) => `${campo}: ${texto}`)
    .join(" · ");
  const message = apiError?.message || "No fue posible iniciar sesión.";
  const isDuplicate = !message || message === summary;
  const generalError = hasMapped && allMapped && isDuplicate && apiError?.status === 400
    ? ""
    : message;

  return { fieldErrors, generalError };
}

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return <main className="page-state">Verificando sesión...</main>;
  }
  if (user) {
    return <Navigate to="/" replace />;
  }

  function clearFieldError(field) {
    if (!fieldErrors[field]) return;
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setFieldErrors({});

    const cleanUsername = username.trim();
    const localErrors = {};
    if (!cleanUsername) localErrors.username = "Debes ingresar tu usuario.";
    if (!password) localErrors.password = "Debes ingresar tu contraseña.";
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setSubmitting(true);
    try {
      await login(cleanUsername, password);
      navigate(location.state?.from?.pathname || "/", { replace: true });
    } catch (loginError) {
      const parsed = splitApiError(loginError, ["username", "password"]);
      setFieldErrors(parsed.fieldErrors);
      setError(parsed.generalError);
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
            className={fieldErrors.username ? "input-error" : undefined}
            aria-invalid={Boolean(fieldErrors.username)}
            value={username}
            onChange={(event) => {
              clearFieldError("username");
              setUsername(event.target.value);
            }}
            required
            autoFocus
          />
          {fieldErrors.username && (
            <span className="field-error" role="alert">{fieldErrors.username}</span>
          )}

          <label htmlFor="password">Contraseña</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            className={fieldErrors.password ? "input-error" : undefined}
            aria-invalid={Boolean(fieldErrors.password)}
            value={password}
            onChange={(event) => {
              clearFieldError("password");
              setPassword(event.target.value);
            }}
            required
          />
          {fieldErrors.password && (
            <span className="field-error" role="alert">{fieldErrors.password}</span>
          )}

          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-primary" type="submit" disabled={submitting}>
            {submitting ? "Ingresando..." : "Iniciar sesión"}
          </button>
        </form>
      </section>
    </main>
  );
}
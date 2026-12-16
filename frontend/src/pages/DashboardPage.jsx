import { useAuth } from "../context/AuthContext.jsx";

export default function DashboardPage() {
  const { user, role } = useAuth();

  return (
    <section className="content-card welcome-card">
      <p className="eyebrow">Panel principal</p>
      <h1>Hola, {user.username}</h1>
      <p>Sesión iniciada como <strong>{role}</strong>. Selecciona una sección desde la navegación.</p>
    </section>
  );
}

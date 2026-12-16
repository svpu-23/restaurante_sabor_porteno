export default function PlaceholderPage({ title, description }) {
  return (
    <section className="content-card placeholder-card">
      <p className="eyebrow">Próximamente</p>
      <h1>{title}</h1>
      <p>{description}</p>
      <span className="status-pill">Módulo en preparación</span>
    </section>
  );
}

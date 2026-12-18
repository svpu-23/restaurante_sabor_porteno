import { useEffect, useState } from "react";
import { apiRequest } from "../api/client.js";

const formateadorCLP = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

function formatearMonto(valor) {
  const numero = Number(valor ?? 0);
  if (Number.isNaN(numero)) return "$0";
  return formateadorCLP.format(numero);
}

export default function ReportesPage() {
  const [fechaFiltro, setFechaFiltro] = useState("");
  const [reporte, setReporte] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  async function cargarReporte(fecha = "") {
    setCargando(true);
    setError(null);
    try {
      const query = fecha ? `?fecha=${encodeURIComponent(fecha)}` : "";
      const data = await apiRequest(`/reportes/ventas/${query}`);
      setReporte(data);
    } catch (err) {
      setReporte(null);
      setError({
        status: err.status || null,
        message: err.message || "No se pudo cargar el reporte de ventas.",
      });
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargarReporte();
  }, []);

  function handleFiltrar(e) {
    e.preventDefault();
    cargarReporte(fechaFiltro);
  }

  function handleVerHoy() {
    setFechaFiltro("");
    cargarReporte("");
  }

  const ventasPorCategoria = Array.isArray(reporte?.ventas_dia_por_categoria)
    ? reporte.ventas_dia_por_categoria
    : [];

  const topPlatos = Array.isArray(reporte?.top_5_platos_mas_pedidos)
    ? reporte.top_5_platos_mas_pedidos
    : [];

  const totalDia = ventasPorCategoria.reduce(
    (acc, item) => acc + Number(item.total_ventas ?? 0),
    0,
  );

  return (
    <section style={{ maxWidth: "960px", margin: "0 auto" }}>
      <header style={{ marginBottom: "20px" }}>
        <h1 style={{ margin: "0 0 6px" }}>Reportes de ventas</h1>
        <p style={{ margin: 0, color: "#4b5563" }}>
          Resumen diario por categoría y top 5 de platos más pedidos (exclusivo
          Administrador).
        </p>
      </header>

      <form
        onSubmit={handleFiltrar}
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "10px",
          alignItems: "center",
          marginBottom: "20px",
        }}
      >
        <label htmlFor="fecha-reporte">
          <strong>Fecha:</strong>
        </label>
        <input
          id="fecha-reporte"
          type="date"
          value={fechaFiltro}
          onChange={(e) => setFechaFiltro(e.target.value)}
          style={{ padding: "8px 10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
        />
        <button className="button" type="submit" disabled={cargando}>
          Consultar
        </button>
        <button
          className="button button-secondary"
          type="button"
          onClick={handleVerHoy}
          disabled={cargando}
        >
          Ver hoy
        </button>
      </form>

      {error && (
        <div
          role="alert"
          style={{
            padding: "12px 16px",
            marginBottom: "16px",
            borderRadius: "8px",
            border: `1px solid ${error.status === 403 ? "#d97706" : "#dc2626"}`,
            backgroundColor: error.status === 403 ? "#fef3c7" : "#fee2e2",
            color: error.status === 403 ? "#78350f" : "#7f1d1d",
          }}
        >
          <strong>{error.status ? `Error ${error.status}: ` : "Error: "}</strong>
          <span>{error.message}</span>
        </div>
      )}

      {cargando && <p>Cargando reporte...</p>}

      {!cargando && reporte && (
        <div style={{ display: "grid", gap: "20px" }}>
          <div style={estiloResumen}>
            <div>
              <span style={{ color: "#475569", fontSize: "0.85rem" }}>
                Fecha consultada
              </span>
              <div style={{ fontSize: "1.25rem", fontWeight: 700 }}>
                {reporte.fecha}
              </div>
            </div>
            <div>
              <span style={{ color: "#475569", fontSize: "0.85rem" }}>
                Total vendido del día
              </span>
              <div style={{ fontSize: "1.25rem", fontWeight: 700 }}>
                {formatearMonto(totalDia)}
              </div>
            </div>
          </div>

          <div style={estiloCard}>
            <h2 style={{ marginTop: 0 }}>Ventas del día por categoría</h2>
            {ventasPorCategoria.length === 0 ? (
              <p style={{ margin: 0, color: "#64748b" }}>
                No hay ventas registradas para esta fecha.
              </p>
            ) : (
              <table style={estiloTabla}>
                <thead>
                  <tr>
                    <th style={estiloTh}>Categoría</th>
                    <th style={{ ...estiloTh, textAlign: "right" }}>Total ventas</th>
                  </tr>
                </thead>
                <tbody>
                  {ventasPorCategoria.map((fila) => (
                    <tr key={fila.categoria}>
                      <td style={estiloTd}>{fila.categoria}</td>
                      <td style={{ ...estiloTd, textAlign: "right" }}>
                        {formatearMonto(fila.total_ventas)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div style={estiloCard}>
            <h2 style={{ marginTop: 0 }}>Top 5 platos más pedidos</h2>
            {topPlatos.length === 0 ? (
              <p style={{ margin: 0, color: "#64748b" }}>
                No hay platos pedidos para esta fecha.
              </p>
            ) : (
              <table style={estiloTabla}>
                <thead>
                  <tr>
                    <th style={estiloTh}>Código</th>
                    <th style={estiloTh}>Plato</th>
                    <th style={{ ...estiloTh, textAlign: "right" }}>Cantidad</th>
                    <th style={{ ...estiloTh, textAlign: "right" }}>Total vendido</th>
                  </tr>
                </thead>
                <tbody>
                  {topPlatos.map((plato) => (
                    <tr key={plato.codigo_plato}>
                      <td style={estiloTd}>{plato.codigo_plato}</td>
                      <td style={estiloTd}>{plato.nombre}</td>
                      <td style={{ ...estiloTd, textAlign: "right" }}>
                        {plato.cantidad_pedida}
                      </td>
                      <td style={{ ...estiloTd, textAlign: "right" }}>
                        {formatearMonto(plato.total_vendido)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

const estiloResumen = {
  display: "flex",
  flexWrap: "wrap",
  gap: "32px",
  padding: "16px 20px",
  borderRadius: "8px",
  backgroundColor: "#f1f5f9",
  border: "1px solid #cbd5e1",
};

const estiloCard = {
  padding: "18px 20px",
  borderRadius: "8px",
  border: "1px solid #e2e8f0",
  backgroundColor: "#ffffff",
};

const estiloTabla = {
  width: "100%",
  borderCollapse: "collapse",
};

const estiloTh = {
  textAlign: "left",
  padding: "10px 8px",
  borderBottom: "2px solid #cbd5e1",
  fontSize: "0.9rem",
};

const estiloTd = {
  padding: "10px 8px",
  borderBottom: "1px solid #e2e8f0",
  fontSize: "0.95rem",
};
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { apiRequest } from "../api/client.js";

const PAGE_SIZE = 10;
const ACTIVE_STATES = new Set(["abierto", "en_cocina", "servido"]);
const STATE_LABELS = {
  abierto: "Abierto",
  en_cocina: "En cocina",
  servido: "Servido",
  pagado: "Pagado",
  anulado: "Anulado",
};

function getList(data) {
  const items = Array.isArray(data) ? data : data?.results;
  if (!Array.isArray(items)) {
    throw new Error("La API devolvió un listado con un formato inesperado.");
  }
  return items;
}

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

function getApiErrorMessage(error, context = "") {
  const status = error?.status;
  const detail = extractErrorDetail(error?.data);
  const lower = detail.toLowerCase();

  if (!status) {
    return "No fue posible conectar con la API. Verifica que Django esté ejecutándose.";
  }
  if (status === 400) {
    if (context === "propina" || lower.includes("propina")) {
      return `Error 400 · Regla R3 (Propina 0%–20%): ${
        detail || "El porcentaje de propina debe estar entre 0% y 20%."
      }`;
    }
    if (context === "cambiar_estado" || lower.includes("estado")) {
      return `Error 400 · Regla R2 (Estados del pedido): ${
        detail || "El estado indicado no es válido."
      }`;
    }
    if (context === "crear_pedido" && lower.includes("mesa")) {
      return `Error 400 · Regla R1 (Mesa activa): ${detail}`;
    }
    return detail
      ? `Error 400 (Validación): ${detail}`
      : "Error 400 (Validación): Revisa los campos del pedido.";
  }
  if (status === 401) {
    return "Error 401 (No autorizado): Tu sesión expiró. Vuelve a iniciar sesión.";
  }
  if (status === 403) {
    const fallbackPermiso =
      context === "cambiar_estado" || context === "propina" || context === "eliminar_pedido"
        ? "Solo un Administrador puede cobrar, anular, modificar propinas o eliminar pedidos."
        : "No tienes permiso para realizar esta acción o tu token CSRF es inválido.";
    return `Error 403 (Acceso denegado): ${detail || fallbackPermiso}`;
  }
  if (status === 404) {
    return detail
      ? `Error 404 (No encontrado): ${detail}`
      : "Error 404 (No encontrado): El pedido, mesa o plato solicitado ya no existe.";
  }
  if (status === 405) {
    return "Error 405 (Método no permitido): El endpoint no admite la operación solicitada.";
  }
  if (status === 409) {
    if (context === "propina" || lower.includes("propina")) {
      return `Error 409 · Regla R3 (Propina 0%–20%): ${
        detail || "La propina debe estar entre 0% y 20% sobre el subtotal."
      }`;
    }
    if (
      context === "cambiar_estado"
      || lower.includes("transici")
      || lower.includes("estado")
      || lower.includes("cerrado")
      || lower.includes("pagado")
      || lower.includes("anulado")
    ) {
      return `Error 409 · Regla R2 (Máquina de estados): ${
        detail || "Solo se permite avanzar: abierto → en_cocina → servido → pagado (o anular desde estados activos)."
      }`;
    }
    if (
      context === "crear_pedido"
      || lower.includes("mesa")
      || lower.includes("activa")
      || lower.includes("ocupad")
      || lower.includes("vigente")
    ) {
      return `Error 409 · Regla R1 (Exclusividad de mesa activa): ${
        detail || "La mesa debe existir, estar activa y no tener otro pedido abierto, en cocina o servido."
      }`;
    }
    if (
      context === "eliminar_pedido"
      || lower.includes("integridad")
      || lower.includes("referenc")
    ) {
      return `Error 409 · Regla R3 (Integridad referencial): ${
        detail || "No fue posible eliminar el pedido por una restricción de integridad."
      }`;
    }
    return `Error 409 · Regla de negocio (R1–R3): ${
      detail || "La acción entra en conflicto con el estado actual del pedido o la mesa."
    }`;
  }
  if (status === 503) {
    return detail
      ? `Error 503 (Base de datos): ${detail}`
      : "Error 503 (Base de datos): No fue posible comunicarse con Oracle FreeSQL.";
  }
  if (status >= 500) {
    return "Error 500 (Servidor): Ocurrió un error interno controlado.";
  }
  return error?.message || "No fue posible completar la solicitud.";
}

function formatCurrency(value) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatDate(value) {
  if (!value) return "Sin fecha";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Fecha no disponible"
    : date.toLocaleString("es-CL", { dateStyle: "medium", timeStyle: "short" });
}

function getOrderTransitions(order, isAdmin) {
  const transitions = [];
  if (order.estado === "abierto") {
    transitions.push({ estado: "en_cocina", label: "Enviar a cocina", kind: "primary" });
  } else if (order.estado === "en_cocina") {
    transitions.push({ estado: "servido", label: "Marcar servido", kind: "primary" });
  } else if (order.estado === "servido" && isAdmin) {
    transitions.push({ estado: "pagado", label: "Cobrar pedido", kind: "primary" });
  }
  if (isAdmin && ACTIVE_STATES.has(order.estado)) {
    transitions.push({ estado: "anulado", label: "Anular", kind: "danger" });
  }
  return transitions;
}

function sumSubtotal(order) {
  return order.detalles.reduce((sum, item) => sum + Number(item.subtotal || 0), 0);
}

export default function PedidosPage() {
  const { user, role } = useAuth();
  const isAdmin = role === "Administrador";
  const [pedidos, setPedidos] = useState([]);
  const [pedidosLoading, setPedidosLoading] = useState(true);
  const [pedidosCount, setPedidosCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ estado: "", mesa: "" });
  const [mesas, setMesas] = useState([]);
  const [platosDisponibles, setPlatosDisponibles] = useState([]);
  const [mesasOcupadas, setMesasOcupadas] = useState(null);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState(null);
  const [propinaPedidoId, setPropinaPedidoId] = useState(null);
  const [porcentajePropina, setPorcentajePropina] = useState("10.00");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [newOrder, setNewOrder] = useState({
    numero_mesa: "",
    items: [{ id: 1, codigo_plato: "", cantidad: "1" }],
  });
  const nextItemId = useRef(2);
  const pedidosRequestId = useRef(0);

  const availableTables = useMemo(
    () => mesas.filter((mesa) => mesa.activa && !mesasOcupadas?.has(mesa.numero)),
    [mesas, mesasOcupadas],
  );

  const loadPedidos = useCallback(async () => {
    const requestId = ++pedidosRequestId.current;
    setPedidosLoading(true);
    const query = new URLSearchParams({
      page: String(page),
      page_size: String(PAGE_SIZE),
    });
    if (filters.estado) query.set("estado", filters.estado);
    if (filters.mesa) query.set("mesa", filters.mesa);

    try {
      const data = await apiRequest(`/pedidos/?${query.toString()}`);
      if (requestId !== pedidosRequestId.current) return;
      const results = getList(data);
      setPedidos(results);
      setPedidosCount(data.count ?? results.length);
      const pages = Math.max(1, data.total_pages || 1);
      setTotalPages(pages);
      if (page > pages) setPage(pages);
    } catch (loadError) {
      if (requestId === pedidosRequestId.current) {
        setError(getApiErrorMessage(loadError, "cargar_pedidos"));
      }
    } finally {
      if (requestId === pedidosRequestId.current) setPedidosLoading(false);
    }
  }, [filters, page]);

  const loadOrderOptions = useCallback(async () => {
    setOptionsLoading(true);
    try {
      const [
        mesasData,
        platosData,
        pedidosAbiertosData,
        pedidosCocinaData,
        pedidosServidosData,
      ] = await Promise.all([
        apiRequest("/mesas/"),
        apiRequest("/platos/?disponible=true"),
        apiRequest("/pedidos/?estado=abierto"),
        apiRequest("/pedidos/?estado=en_cocina"),
        apiRequest("/pedidos/?estado=servido"),
      ]);
      const activeOrders = [
        ...getList(pedidosAbiertosData),
        ...getList(pedidosCocinaData),
        ...getList(pedidosServidosData),
      ];
      setMesas(getList(mesasData));
      setPlatosDisponibles(getList(platosData));
      setMesasOcupadas(
        new Set(
          activeOrders.map((order) => order.numero_mesa),
        ),
      );
    } catch (loadError) {
      setMesasOcupadas(null);
      setError(getApiErrorMessage(loadError, "cargar_opciones"));
    } finally {
      setOptionsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPedidos();
  }, [loadPedidos]);

  useEffect(() => {
    loadOrderOptions();
  }, [loadOrderOptions]);

  function clearNotices() {
    setError("");
    setSuccess("");
  }

  function reportFailure(actionError, context) {
    setSuccess("");
    setError(getApiErrorMessage(actionError, context));
  }

  async function createOrder(event) {
    event.preventDefault();
    clearNotices();
    setCreating(true);
    try {
      await apiRequest("/pedidos/", {
        method: "POST",
        body: JSON.stringify({
          numero_mesa: Number(newOrder.numero_mesa),
          garzon: user.username,
          porcentaje_propina: "10.00",
          items: newOrder.items.map((item) => ({
            codigo_plato: item.codigo_plato,
            cantidad: Number(item.cantidad),
          })),
        }),
      });
      setNewOrder({
        numero_mesa: "",
        items: [{ id: nextItemId.current++, codigo_plato: "", cantidad: "1" }],
      });
      setSuccess("Pedido creado correctamente.");
      setPage(1);
      await Promise.all([loadPedidos(), loadOrderOptions()]);
    } catch (actionError) {
      reportFailure(actionError, "crear_pedido");
    } finally {
      setCreating(false);
    }
  }

  function updateOrderItem(id, field, value) {
    setNewOrder((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    }));
  }

  function addOrderItem() {
    setNewOrder((current) => ({
      ...current,
      items: [
        ...current.items,
        { id: nextItemId.current++, codigo_plato: "", cantidad: "1" },
      ],
    }));
  }

  function removeOrderItem(id) {
    setNewOrder((current) => ({
      ...current,
      items: current.items.filter((item) => item.id !== id),
    }));
  }

  async function changeOrderState(order, estado) {
    clearNotices();
    setPendingOrderId(order.id_pedido);
    try {
      await apiRequest(`/pedidos/${order.id_pedido}/`, {
        method: "PATCH",
        body: JSON.stringify({ estado }),
      });
      if (!ACTIVE_STATES.has(estado)) setPropinaPedidoId(null);
      setSuccess(`Pedido #${order.id_pedido}: ${STATE_LABELS[estado].toLowerCase()}.`);
      await Promise.all([loadPedidos(), loadOrderOptions()]);
    } catch (actionError) {
      reportFailure(actionError, "cambiar_estado");
    } finally {
      setPendingOrderId(null);
    }
  }

  function beginTipEdit(order) {
    const subtotal = sumSubtotal(order);
    const currentRate = subtotal > 0 ? (Number(order.propina) / subtotal) * 100 : 0;
    setPorcentajePropina(
      Math.min(20, Math.max(0, currentRate)).toFixed(2),
    );
    setPropinaPedidoId(order.id_pedido);
    clearNotices();
  }

  async function saveTip(order) {
    clearNotices();
    setPendingOrderId(order.id_pedido);
    try {
      await apiRequest(`/pedidos/${order.id_pedido}/propina/`, {
        method: "PATCH",
        body: JSON.stringify({ porcentaje_propina: Number(porcentajePropina).toFixed(2) }),
      });
      setPropinaPedidoId(null);
      setSuccess(`Propina del pedido #${order.id_pedido} actualizada.`);
      await loadPedidos();
    } catch (actionError) {
      reportFailure(actionError, "propina");
    } finally {
      setPendingOrderId(null);
    }
  }

  async function deleteOrder(order) {
    if (!window.confirm(`¿Eliminar el pedido #${order.id_pedido}?`)) return;
    clearNotices();
    setPendingOrderId(order.id_pedido);
    try {
      await apiRequest(`/pedidos/${order.id_pedido}/`, { method: "DELETE" });
      setSuccess(`Pedido #${order.id_pedido} eliminado.`);
      await Promise.all([loadPedidos(), loadOrderOptions()]);
    } catch (actionError) {
      reportFailure(actionError, "eliminar_pedido");
    } finally {
      setPendingOrderId(null);
    }
  }

  function changeFilter(field, value) {
    clearNotices();
    setPage(1);
    setFilters((current) => ({ ...current, [field]: value }));
  }

  return (
    <section className="orders-page">
      <header className="orders-heading">
        <div>
          <p className="eyebrow">Servicio</p>
          <h1>Pedidos</h1>
          <p>Gestiona los pedidos, sus detalles y el avance del servicio.</p>
        </div>
        <span className="orders-role">{role}</span>
      </header>

      {error && (
        <div className="orders-alert orders-alert-error" role="alert">
          <strong>No se pudo completar la operación.</strong> {error}
          <button type="button" aria-label="Cerrar alerta" onClick={() => setError("")}>×</button>
        </div>
      )}
      {success && (
        <div className="orders-alert orders-alert-success" role="status">
          {success}
          <button type="button" aria-label="Cerrar alerta" onClick={() => setSuccess("")}>×</button>
        </div>
      )}

      <section className="orders-panel order-create-panel">
        <div className="orders-panel-heading">
          <div>
            <p className="eyebrow">Nuevo servicio</p>
            <h2>Crear pedido</h2>
          </div>
          <span className="orders-count">
            {optionsLoading
              ? "Verificando mesas..."
              : mesasOcupadas === null
                ? "Disponibilidad no verificada"
                : `${availableTables.length} mesas disponibles`}
          </span>
        </div>
        <form className="order-form" onSubmit={createOrder}>
          <label className="order-table-field">
            Mesa disponible
            <select
              required
              value={newOrder.numero_mesa}
              onChange={(event) => setNewOrder({ ...newOrder, numero_mesa: event.target.value })}
              disabled={creating || optionsLoading || mesasOcupadas === null || availableTables.length === 0}
            >
              <option value="" disabled>
                {optionsLoading ? "Cargando mesas..." : "Selecciona una mesa"}
              </option>
              {availableTables.map((mesa) => (
                <option key={mesa.numero} value={mesa.numero}>Mesa {mesa.numero} · {mesa.capacidad} personas</option>
              ))}
            </select>
          </label>
          <div className="order-items-heading">
            <h3>Detalle del pedido</h3>
            <button
              className="order-link-button"
              type="button"
              onClick={addOrderItem}
              disabled={creating || platosDisponibles.length === 0}
            >
              + Agregar plato
            </button>
          </div>
          <div className="order-item-list">
            {newOrder.items.map((item) => {
              const selectedCodes = new Set(
                newOrder.items
                  .filter((other) => other.id !== item.id)
                  .map((other) => other.codigo_plato),
              );
              return (
                <div className="order-item-editor" key={item.id}>
                  <label>
                    Plato
                    <select
                      required
                      value={item.codigo_plato}
                      onChange={(event) => updateOrderItem(item.id, "codigo_plato", event.target.value)}
                      disabled={creating || optionsLoading || platosDisponibles.length === 0}
                    >
                      <option value="" disabled>Selecciona un plato</option>
                      {platosDisponibles.map((plato) => (
                        <option
                          key={plato.codigo}
                          value={plato.codigo}
                          disabled={selectedCodes.has(plato.codigo)}
                        >
                          {plato.nombre} · {formatCurrency(plato.precio)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="order-quantity-field">
                    Cantidad
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={item.cantidad}
                      onChange={(event) => updateOrderItem(item.id, "cantidad", event.target.value)}
                      disabled={creating}
                    />
                  </label>
                  <button
                    className="order-remove-button"
                    type="button"
                    aria-label="Quitar plato del pedido"
                    onClick={() => removeOrderItem(item.id)}
                    disabled={creating || newOrder.items.length === 1}
                  >
                    Quitar
                  </button>
                </div>
              );
            })}
          </div>
          {platosDisponibles.length === 0 && !optionsLoading && (
            <p className="orders-help">No hay platos disponibles para agregar al pedido.</p>
          )}
          {availableTables.length === 0 && !optionsLoading && (
            <p className="orders-help">No hay mesas activas sin pedidos vigentes en este momento.</p>
          )}
          <div className="order-create-footer">
            <span>El pedido se enviará con una propina inicial del 10%.</span>
            <button
              type="submit"
              className="order-button order-button-primary"
              disabled={
                creating
                || optionsLoading
                || mesasOcupadas === null
                || availableTables.length === 0
                || platosDisponibles.length === 0
              }
            >
              {creating ? "Creando pedido..." : "Crear pedido"}
            </button>
          </div>
        </form>
      </section>

      <section className="orders-panel">
        <div className="orders-panel-heading orders-list-heading">
          <div>
            <p className="eyebrow">Seguimiento</p>
            <h2>Pedidos registrados</h2>
            <p>{pedidosCount} pedidos · Página {page} de {totalPages}</p>
          </div>
          <button
            className="order-button order-button-light"
            type="button"
            onClick={() => {
              clearNotices();
              loadPedidos();
              loadOrderOptions();
            }}
            disabled={pedidosLoading || optionsLoading}
          >
            Actualizar
          </button>
        </div>

        <div className="orders-filters">
          <label>
            Estado
            <select value={filters.estado} onChange={(event) => changeFilter("estado", event.target.value)}>
              <option value="">Todos los estados</option>
              {Object.entries(STATE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            Mesa
            <select value={filters.mesa} onChange={(event) => changeFilter("mesa", event.target.value)}>
              <option value="">Todas las mesas</option>
              {mesas.map((mesa) => (
                <option key={mesa.numero} value={mesa.numero}>Mesa {mesa.numero}</option>
              ))}
            </select>
          </label>
        </div>

        {pedidosLoading ? (
          <div className="orders-empty">Cargando pedidos...</div>
        ) : pedidos.length === 0 ? (
          <div className="orders-empty">No se encontraron pedidos con estos filtros.</div>
        ) : (
          <div className="order-list">
            {pedidos.map((order) => {
              const transitions = getOrderTransitions(order, isAdmin);
              const subtotal = sumSubtotal(order);
              const isPending = pendingOrderId === order.id_pedido;
              return (
                <article className="order-card" key={order.id_pedido}>
                  <header className="order-card-header">
                    <div className="order-title">
                      <span className="order-id">Pedido #{order.id_pedido}</span>
                      <span className="order-table">Mesa {order.numero_mesa}</span>
                    </div>
                    <span className={`order-status status-${order.estado}`}>
                      {STATE_LABELS[order.estado] || order.estado}
                    </span>
                  </header>
                  <div className="order-meta">
                    <span><strong>Fecha:</strong> {formatDate(order.fecha)}</span>
                    <span><strong>Garzón:</strong> {order.garzon}</span>
                  </div>

                  <div className="order-detail-wrap">
                    <h3>Detalle</h3>
                    {order.detalles.length === 0 ? (
                      <p className="orders-help">Este pedido no tiene ítems asociados.</p>
                    ) : (
                      <div className="order-detail-list">
                        {order.detalles.map((detail) => (
                          <div className="order-detail-row" key={detail.id_detalle}>
                            <div>
                              <span className="detail-name">{detail.nombre_plato}</span>
                              <span className="detail-code">{detail.codigo_plato}</span>
                              {detail.observacion && (
                                <span className="detail-note">{detail.observacion}</span>
                              )}
                            </div>
                            <span className="detail-quantity">× {detail.cantidad}</span>
                            <span className="detail-unit">{formatCurrency(detail.precio_unitario)} c/u</span>
                            <strong className="detail-subtotal">{formatCurrency(detail.subtotal)}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="order-totals">
                    <span>Subtotal <strong>{formatCurrency(subtotal)}</strong></span>
                    <span>Propina <strong>{formatCurrency(order.propina)}</strong></span>
                    <span className="order-total">Total <strong>{formatCurrency(order.total)}</strong></span>
                  </div>

                  {propinaPedidoId === order.id_pedido && isAdmin && ACTIVE_STATES.has(order.estado) && (
                    <form
                      className="order-tip-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        saveTip(order);
                      }}
                    >
                      <label>
                        Porcentaje de propina
                        <input
                          type="number"
                          min="0"
                          max="20"
                          step="0.01"
                          required
                          value={porcentajePropina}
                          onChange={(event) => setPorcentajePropina(event.target.value)}
                        />
                      </label>
                      <span>% (máximo 20%)</span>
                      <button className="order-button order-button-primary" type="submit" disabled={isPending}>
                        Guardar propina
                      </button>
                      <button
                        className="order-button order-button-light"
                        type="button"
                        onClick={() => setPropinaPedidoId(null)}
                      >
                        Cancelar
                      </button>
                    </form>
                  )}

                  <footer className="order-actions">
                    <div className="order-transition-actions">
                      {transitions.map((transition) => (
                        <button
                          key={transition.estado}
                          className={`order-button ${transition.kind === "danger" ? "order-button-danger" : "order-button-primary"}`}
                          type="button"
                          disabled={isPending}
                          onClick={() => changeOrderState(order, transition.estado)}
                        >
                          {isPending ? "Procesando..." : transition.label}
                        </button>
                      ))}
                    </div>
                    {isAdmin && (
                      <div className="order-admin-actions">
                        {ACTIVE_STATES.has(order.estado) && (
                          <button
                            className="order-button order-button-light"
                            type="button"
                            disabled={isPending}
                            onClick={() => beginTipEdit(order)}
                          >
                            Registrar propina
                          </button>
                        )}
                        <button
                          className="order-button order-button-danger"
                          type="button"
                          disabled={isPending}
                          onClick={() => deleteOrder(order)}
                        >
                          Eliminar
                        </button>
                      </div>
                    )}
                  </footer>
                </article>
              );
            })}
          </div>
        )}

        <nav className="orders-pagination" aria-label="Paginación de pedidos">
          <button
            className="order-button order-button-light"
            type="button"
            disabled={page <= 1 || pedidosLoading}
            onClick={() => setPage((current) => current - 1)}
          >
            Anterior
          </button>
          <span>Página {page} de {totalPages}</span>
          <button
            className="order-button order-button-light"
            type="button"
            disabled={page >= totalPages || pedidosLoading}
            onClick={() => setPage((current) => current + 1)}
          >
            Siguiente
          </button>
        </nav>
      </section>
    </section>
  );
}
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../api/client.js";

const EMPTY_MESA = { numero: "", capacidad: "2", activa: true };
const EMPTY_CATEGORIA = { nombre: "" };
const EMPTY_PLATO = {
  codigo: "",
  nombre: "",
  id_categoria: "",
  precio: "",
  disponible: true,
};

const TABS = [
  { id: "mesas", label: "Mesas" },
  { id: "categorias", label: "Categorías" },
  { id: "platos", label: "Platos" },
];

function formatApiError(error) {
  const status = error.status;
  const data = error.data;

  if (status === 400 && data && typeof data === "object") {
    if (data.detail) return `Datos inválidos: ${data.detail}`;
    const details = Object.entries(data)
      .map(([field, messages]) => {
        const text = Array.isArray(messages) ? messages.join(" ") : String(messages);
        return `${field}: ${text}`;
      })
      .join(" · ");
    return details ? `Revisa los datos ingresados. ${details}` : error.message;
  }
  if (status === 403) {
    return data?.detail || "No tienes permisos para realizar esta acción. Se requiere el rol Administrador.";
  }
  if (status === 404) {
    return data?.detail || "El registro solicitado ya no existe o la ruta no está disponible.";
  }
  return error.message || "No fue posible completar la solicitud.";
}

async function fetchList(path) {
  const data = await apiRequest(path);
  const items = Array.isArray(data) ? data : data?.results;
  if (!Array.isArray(items)) {
    throw new Error("La API devolvió un listado con un formato inesperado.");
  }
  return items;
}

function recordPath(path, id) {
  return `${path}${encodeURIComponent(id)}/`;
}

function ActionButtons({ onEdit, onDelete, deleting }) {
  return (
    <div className="master-actions">
      <button className="master-button master-button-light" type="button" onClick={onEdit}>
        Editar
      </button>
      <button
        className="master-button master-button-danger"
        type="button"
        onClick={onDelete}
        disabled={deleting}
      >
        {deleting ? "Eliminando..." : "Eliminar"}
      </button>
    </div>
  );
}

export default function MaestrasPage() {
  const [activeTab, setActiveTab] = useState("mesas");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [mesas, setMesas] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [platos, setPlatos] = useState([]);
  const [loadingMesas, setLoadingMesas] = useState(true);
  const [loadingCategorias, setLoadingCategorias] = useState(true);
  const [loadingPlatos, setLoadingPlatos] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");

  const [mesaForm, setMesaForm] = useState(EMPTY_MESA);
  const [editingMesa, setEditingMesa] = useState(null);
  const [categoriaForm, setCategoriaForm] = useState(EMPTY_CATEGORIA);
  const [editingCategoria, setEditingCategoria] = useState(null);
  const [platoForm, setPlatoForm] = useState(EMPTY_PLATO);
  const [editingPlato, setEditingPlato] = useState(null);
  const [filters, setFilters] = useState({
    categoria: "",
    disponible: "",
    search: "",
  });
  const platosRequestId = useRef(0);

  const categoriasById = useMemo(
    () => new Map(categorias.map((categoria) => [categoria.id_categoria, categoria.nombre])),
    [categorias],
  );

  const loadMesas = useCallback(async () => {
    setLoadingMesas(true);
    try {
      setMesas(await fetchList("/mesas/"));
    } catch (loadError) {
      setError(formatApiError(loadError));
    } finally {
      setLoadingMesas(false);
    }
  }, []);

  const loadCategorias = useCallback(async () => {
    setLoadingCategorias(true);
    try {
      setCategorias(await fetchList("/categorias/"));
    } catch (loadError) {
      setError(formatApiError(loadError));
    } finally {
      setLoadingCategorias(false);
    }
  }, []);

  const loadPlatos = useCallback(async () => {
    const requestId = ++platosRequestId.current;
    setLoadingPlatos(true);
    const query = new URLSearchParams();
    if (filters.categoria) query.set("categoria", filters.categoria);
    if (filters.disponible) query.set("disponible", filters.disponible);
    if (filters.search.trim()) query.set("search", filters.search.trim());
    const queryString = query.toString();
    const suffix = queryString ? `?${queryString}` : "";

    try {
      const results = await fetchList(`/platos/${suffix}`);
      if (requestId === platosRequestId.current) setPlatos(results);
    } catch (loadError) {
      if (requestId === platosRequestId.current) setError(formatApiError(loadError));
    } finally {
      if (requestId === platosRequestId.current) setLoadingPlatos(false);
    }
  }, [filters]);

  useEffect(() => {
    loadMesas();
    loadCategorias();
  }, [loadMesas, loadCategorias]);

  useEffect(() => {
    const timeoutId = window.setTimeout(loadPlatos, 250);
    return () => window.clearTimeout(timeoutId);
  }, [loadPlatos]);

  function clearNotices() {
    setError("");
    setSuccess("");
  }

  function reportFailure(actionError) {
    setSuccess("");
    setError(formatApiError(actionError));
  }

  async function saveMesa(event) {
    event.preventDefault();
    clearNotices();
    setSaving(true);
    const payload = {
      capacidad: Number(mesaForm.capacidad),
      activa: mesaForm.activa,
    };
    if (!editingMesa && mesaForm.numero !== "") {
      payload.numero = Number(mesaForm.numero);
    }

    try {
      if (editingMesa) {
        await apiRequest(recordPath("/mesas/", editingMesa.numero), {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/mesas/", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setMesaForm(EMPTY_MESA);
      setEditingMesa(null);
      setSuccess(editingMesa ? "Mesa actualizada correctamente." : "Mesa creada correctamente.");
      await loadMesas();
    } catch (actionError) {
      reportFailure(actionError);
    } finally {
      setSaving(false);
    }
  }

  function editMesa(mesa) {
    clearNotices();
    setEditingMesa(mesa);
    setMesaForm({
      numero: String(mesa.numero),
      capacidad: String(mesa.capacidad),
      activa: Boolean(mesa.activa),
    });
  }

  async function deleteMesa(mesa) {
    if (!window.confirm(`¿Eliminar la mesa ${mesa.numero}?`)) return;
    clearNotices();
    setDeletingId(String(mesa.numero));
    try {
      await apiRequest(recordPath("/mesas/", mesa.numero), { method: "DELETE" });
      setSuccess(`Mesa ${mesa.numero} eliminada correctamente.`);
      if (editingMesa?.numero === mesa.numero) {
        setEditingMesa(null);
        setMesaForm(EMPTY_MESA);
      }
      await loadMesas();
    } catch (actionError) {
      reportFailure(actionError);
    } finally {
      setDeletingId("");
    }
  }

  async function saveCategoria(event) {
    event.preventDefault();
    clearNotices();
    setSaving(true);
    const payload = { nombre: categoriaForm.nombre.trim() };

    try {
      if (editingCategoria) {
        await apiRequest(recordPath("/categorias/", editingCategoria.id_categoria), {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/categorias/", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setCategoriaForm(EMPTY_CATEGORIA);
      setEditingCategoria(null);
      setSuccess(
        editingCategoria
          ? "Categoría actualizada correctamente."
          : "Categoría creada correctamente.",
      );
      await loadCategorias();
    } catch (actionError) {
      reportFailure(actionError);
    } finally {
      setSaving(false);
    }
  }

  function editCategoria(categoria) {
    clearNotices();
    setEditingCategoria(categoria);
    setCategoriaForm({ nombre: categoria.nombre });
  }

  async function deleteCategoria(categoria) {
    if (!window.confirm(`¿Eliminar la categoría "${categoria.nombre}"?`)) return;
    clearNotices();
    setDeletingId(String(categoria.id_categoria));
    try {
      await apiRequest(recordPath("/categorias/", categoria.id_categoria), {
        method: "DELETE",
      });
      setSuccess("Categoría eliminada correctamente.");
      if (editingCategoria?.id_categoria === categoria.id_categoria) {
        setEditingCategoria(null);
        setCategoriaForm(EMPTY_CATEGORIA);
      }
      await loadCategorias();
    } catch (actionError) {
      reportFailure(actionError);
    } finally {
      setDeletingId("");
    }
  }

  async function savePlato(event) {
    event.preventDefault();
    clearNotices();
    setSaving(true);
    const payload = {
      codigo: platoForm.codigo.trim(),
      nombre: platoForm.nombre.trim(),
      id_categoria: Number(platoForm.id_categoria),
      precio: Number(platoForm.precio).toFixed(2),
      disponible: platoForm.disponible,
    };

    try {
      if (editingPlato) {
        await apiRequest(recordPath("/platos/", editingPlato.codigo), {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/platos/", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setPlatoForm(EMPTY_PLATO);
      setEditingPlato(null);
      setSuccess(editingPlato ? "Plato actualizado correctamente." : "Plato creado correctamente.");
      await loadPlatos();
    } catch (actionError) {
      reportFailure(actionError);
    } finally {
      setSaving(false);
    }
  }

  function editPlato(plato) {
    clearNotices();
    setEditingPlato(plato);
    setPlatoForm({
      codigo: plato.codigo,
      nombre: plato.nombre,
      id_categoria: String(plato.id_categoria),
      precio: String(plato.precio),
      disponible: Boolean(plato.disponible),
    });
  }

  async function deletePlato(plato) {
    if (!window.confirm(`¿Eliminar el plato "${plato.nombre}" (${plato.codigo})?`)) return;
    clearNotices();
    setDeletingId(plato.codigo);
    try {
      await apiRequest(recordPath("/platos/", plato.codigo), { method: "DELETE" });
      setSuccess(`Plato "${plato.nombre}" eliminado correctamente.`);
      if (editingPlato?.codigo === plato.codigo) {
        setEditingPlato(null);
        setPlatoForm(EMPTY_PLATO);
      }
      await loadPlatos();
    } catch (actionError) {
      reportFailure(actionError);
    } finally {
      setDeletingId("");
    }
  }

  return (
    <section className="masters-page">
      <header className="masters-heading">
        <div>
          <p className="eyebrow">Administración</p>
          <h1>Mantención de maestras</h1>
          <p>Administra mesas, categorías y platos del restaurante.</p>
        </div>
      </header>

      <div className="masters-tabs" role="tablist" aria-label="Maestras">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            className={activeTab === tab.id ? "masters-tab active" : "masters-tab"}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`panel-${tab.id}`}
            onClick={() => {
              clearNotices();
              setActiveTab(tab.id);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="masters-alert masters-alert-error" role="alert">
          <strong>No se pudo completar la operación.</strong> {error}
          <button type="button" aria-label="Cerrar alerta" onClick={() => setError("")}>×</button>
        </div>
      )}
      {success && (
        <div className="masters-alert masters-alert-success" role="status">
          {success}
          <button type="button" aria-label="Cerrar alerta" onClick={() => setSuccess("")}>×</button>
        </div>
      )}

      {activeTab === "mesas" && (
        <div id="panel-mesas" className="masters-layout" role="tabpanel" aria-labelledby="tab-mesas">
          <section className="masters-panel">
            <div className="masters-panel-heading">
              <div>
                <h2>Mesas</h2>
                <p>{mesas.length} registros</p>
              </div>
              <button
                type="button"
                className="master-button master-button-light"
                onClick={loadMesas}
                disabled={loadingMesas}
              >
                Actualizar
              </button>
            </div>
            <div className="masters-table-wrap">
              <table className="masters-table">
                <thead>
                  <tr><th>Número</th><th>Capacidad</th><th>Estado</th><th>Acciones</th></tr>
                </thead>
                <tbody>
                  {loadingMesas ? (
                    <tr><td colSpan="4" className="table-state">Cargando mesas...</td></tr>
                  ) : mesas.length === 0 ? (
                    <tr><td colSpan="4" className="table-state">No hay mesas registradas.</td></tr>
                  ) : mesas.map((mesa) => (
                    <tr key={mesa.numero}>
                      <td className="table-primary">Mesa {mesa.numero}</td>
                      <td>{mesa.capacidad} personas</td>
                      <td><span className={mesa.activa ? "state-tag is-active" : "state-tag is-inactive"}>{mesa.activa ? "Activa" : "Inactiva"}</span></td>
                      <td>
                        <ActionButtons
                          onEdit={() => editMesa(mesa)}
                          onDelete={() => deleteMesa(mesa)}
                          deleting={deletingId === String(mesa.numero)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="masters-panel masters-form-panel">
            <h2>{editingMesa ? `Editar mesa ${editingMesa.numero}` : "Nueva mesa"}</h2>
            <form className="master-form" onSubmit={saveMesa}>
              {!editingMesa && (
                <label>
                  Número <span className="optional-label">(opcional)</span>
                  <input
                    type="number"
                    min="1"
                    value={mesaForm.numero}
                    onChange={(event) => setMesaForm({ ...mesaForm, numero: event.target.value })}
                    placeholder="Asignar automáticamente"
                  />
                </label>
              )}
              <label>
                Capacidad
                <input
                  type="number"
                  min="1"
                  required
                  value={mesaForm.capacidad}
                  onChange={(event) => setMesaForm({ ...mesaForm, capacidad: event.target.value })}
                />
              </label>
              <label>
                Estado
                <select
                  value={String(mesaForm.activa)}
                  onChange={(event) => setMesaForm({ ...mesaForm, activa: event.target.value === "true" })}
                >
                  <option value="true">Activa</option>
                  <option value="false">Inactiva</option>
                </select>
              </label>
              <div className="master-form-actions">
                <button className="master-button master-button-primary" type="submit" disabled={saving}>
                  {saving ? "Guardando..." : editingMesa ? "Guardar cambios" : "Crear mesa"}
                </button>
                {editingMesa && (
                  <button
                    className="master-button master-button-light"
                    type="button"
                    onClick={() => {
                      setEditingMesa(null);
                      setMesaForm(EMPTY_MESA);
                    }}
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      )}

      {activeTab === "categorias" && (
        <div id="panel-categorias" className="masters-layout" role="tabpanel" aria-labelledby="tab-categorias">
          <section className="masters-panel">
            <div className="masters-panel-heading">
              <div>
                <h2>Categorías de plato</h2>
                <p>{categorias.length} registros</p>
              </div>
              <button
                type="button"
                className="master-button master-button-light"
                onClick={loadCategorias}
                disabled={loadingCategorias}
              >
                Actualizar
              </button>
            </div>
            <div className="masters-table-wrap">
              <table className="masters-table">
                <thead>
                  <tr><th>ID</th><th>Nombre</th><th>Acciones</th></tr>
                </thead>
                <tbody>
                  {loadingCategorias ? (
                    <tr><td colSpan="3" className="table-state">Cargando categorías...</td></tr>
                  ) : categorias.length === 0 ? (
                    <tr><td colSpan="3" className="table-state">No hay categorías registradas.</td></tr>
                  ) : categorias.map((categoria) => (
                    <tr key={categoria.id_categoria}>
                      <td>{categoria.id_categoria}</td>
                      <td className="table-primary">{categoria.nombre}</td>
                      <td>
                        <ActionButtons
                          onEdit={() => editCategoria(categoria)}
                          onDelete={() => deleteCategoria(categoria)}
                          deleting={deletingId === String(categoria.id_categoria)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="masters-panel masters-form-panel">
            <h2>{editingCategoria ? "Editar categoría" : "Nueva categoría"}</h2>
            <form className="master-form" onSubmit={saveCategoria}>
              <label>
                Nombre
                <input
                  type="text"
                  maxLength="100"
                  required
                  value={categoriaForm.nombre}
                  onChange={(event) => setCategoriaForm({ nombre: event.target.value })}
                />
              </label>
              <label>
                Descripción
                <textarea
                  disabled
                  readOnly
                  value=""
                  placeholder="No disponible en la API actual"
                  rows="3"
                />
              </label>
              <p className="master-hint">
                El endpoint de categorías actualmente solo permite guardar el nombre.
              </p>
              <div className="master-form-actions">
                <button className="master-button master-button-primary" type="submit" disabled={saving}>
                  {saving ? "Guardando..." : editingCategoria ? "Guardar cambios" : "Crear categoría"}
                </button>
                {editingCategoria && (
                  <button
                    className="master-button master-button-light"
                    type="button"
                    onClick={() => {
                      setEditingCategoria(null);
                      setCategoriaForm(EMPTY_CATEGORIA);
                    }}
                  >
                    Cancelar
                  </button>
                )}
              </div>
            </form>
          </section>
        </div>
      )}

      {activeTab === "platos" && (
        <div id="panel-platos" className="masters-layout masters-layout-platos" role="tabpanel" aria-labelledby="tab-platos">
          <section className="masters-panel">
            <div className="masters-panel-heading">
              <div>
                <h2>Platos</h2>
                <p>{platos.length} resultados</p>
              </div>
              <button
                type="button"
                className="master-button master-button-light"
                onClick={loadPlatos}
                disabled={loadingPlatos}
              >
                Actualizar
              </button>
            </div>
            <div className="master-filters">
              <label className="filter-search">
                Buscar
                <input
                  type="search"
                  value={filters.search}
                  onChange={(event) => {
                    clearNotices();
                    setFilters({ ...filters, search: event.target.value });
                  }}
                  placeholder="Nombre o código"
                />
              </label>
              <label>
                Categoría
                <select
                  value={filters.categoria}
                  onChange={(event) => {
                    clearNotices();
                    setFilters({ ...filters, categoria: event.target.value });
                  }}
                >
                  <option value="">Todas</option>
                  {categorias.map((categoria) => (
                    <option key={categoria.id_categoria} value={categoria.id_categoria}>
                      {categoria.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Disponibilidad
                <select
                  value={filters.disponible}
                  onChange={(event) => {
                    clearNotices();
                    setFilters({ ...filters, disponible: event.target.value });
                  }}
                >
                  <option value="">Todas</option>
                  <option value="true">Disponible</option>
                  <option value="false">No disponible</option>
                </select>
              </label>
            </div>
            <div className="masters-table-wrap">
              <table className="masters-table">
                <thead>
                  <tr><th>Plato</th><th>Categoría</th><th>Precio</th><th>Estado</th><th>Acciones</th></tr>
                </thead>
                <tbody>
                  {loadingPlatos ? (
                    <tr><td colSpan="5" className="table-state">Cargando platos...</td></tr>
                  ) : platos.length === 0 ? (
                    <tr><td colSpan="5" className="table-state">No se encontraron platos.</td></tr>
                  ) : platos.map((plato) => (
                    <tr key={plato.codigo}>
                      <td>
                        <span className="table-primary">{plato.nombre}</span>
                        <span className="table-subtext">{plato.codigo}</span>
                      </td>
                      <td>{categoriasById.get(plato.id_categoria) || `Categoría ${plato.id_categoria}`}</td>
                      <td>{new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 2 }).format(Number(plato.precio))}</td>
                      <td><span className={plato.disponible ? "state-tag is-active" : "state-tag is-inactive"}>{plato.disponible ? "Disponible" : "No disponible"}</span></td>
                      <td>
                        <ActionButtons
                          onEdit={() => editPlato(plato)}
                          onDelete={() => deletePlato(plato)}
                          deleting={deletingId === plato.codigo}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="masters-panel masters-form-panel">
            <h2>{editingPlato ? `Editar plato ${editingPlato.codigo}` : "Nuevo plato"}</h2>
            <form className="master-form" onSubmit={savePlato}>
              <label>
                Código
                <input
                  type="text"
                  maxLength="20"
                  required
                  disabled={Boolean(editingPlato)}
                  value={platoForm.codigo}
                  onChange={(event) => setPlatoForm({ ...platoForm, codigo: event.target.value })}
                />
              </label>
              {editingPlato && (
                <p className="master-hint">
                  El código identifica el plato y el endpoint actual no permite modificarlo.
                </p>
              )}
              <label>
                Nombre
                <input
                  type="text"
                  maxLength="100"
                  required
                  value={platoForm.nombre}
                  onChange={(event) => setPlatoForm({ ...platoForm, nombre: event.target.value })}
                />
              </label>
              <label>
                Precio
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={platoForm.precio}
                  onChange={(event) => setPlatoForm({ ...platoForm, precio: event.target.value })}
                />
              </label>
              <label>
                Categoría
                <select
                  required
                  value={platoForm.id_categoria}
                  onChange={(event) => setPlatoForm({ ...platoForm, id_categoria: event.target.value })}
                >
                  <option value="" disabled>Selecciona una categoría</option>
                  {categorias.map((categoria) => (
                    <option key={categoria.id_categoria} value={categoria.id_categoria}>
                      {categoria.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Disponibilidad
                <select
                  value={String(platoForm.disponible)}
                  onChange={(event) => setPlatoForm({ ...platoForm, disponible: event.target.value === "true" })}
                >
                  <option value="true">Disponible</option>
                  <option value="false">No disponible</option>
                </select>
              </label>
              <div className="master-form-actions">
                <button
                  className="master-button master-button-primary"
                  type="submit"
                  disabled={saving || categorias.length === 0}
                >
                  {saving ? "Guardando..." : editingPlato ? "Guardar cambios" : "Crear plato"}
                </button>
                {editingPlato && (
                  <button
                    className="master-button master-button-light"
                    type="button"
                    onClick={() => {
                      setEditingPlato(null);
                      setPlatoForm(EMPTY_PLATO);
                    }}
                  >
                    Cancelar
                  </button>
                )}
              </div>
              {categorias.length === 0 && (
                <p className="master-hint">Crea primero una categoría para poder registrar platos.</p>
              )}
            </form>
          </section>
        </div>
      )}
    </section>
  );
}

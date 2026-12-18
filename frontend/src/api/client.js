const API_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api").replace(
  /\/+$/,
  "",
);
let csrfTokenFromResponse = "";

const FALLBACK_POR_ESTADO = {
  400: "Datos inválidos. Revisa los campos del formulario.",
  401: "Credenciales inválidas o sesión expirada. Vuelve a iniciar sesión.",
  403: "No tienes permisos para realizar esta acción (rol o token CSRF inválido).",
  404: "El recurso o registro solicitado no existe.",
  409: "La acción incumple una regla de negocio o integridad (R1–R3).",
  500: "Error interno controlado en el servidor.",
  503: "Error de comunicación con la base de datos. Intenta nuevamente.",
};

export class ApiError extends Error {
  constructor(message, status, data, fieldErrors = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    this.fieldErrors = fieldErrors;
  }
}

function formatearValor(valor) {
  if (Array.isArray(valor)) return valor.map(formatearValor).join(", ");
  if (valor && typeof valor === "object") {
    return Object.entries(valor)
      .map(([k, v]) => `${k}: ${formatearValor(v)}`)
      .join(" | ");
  }
  return String(valor);
}

function extraerErrorApi(status, data) {
  const fieldErrors = {};

  if (typeof data === "string") {
    const limpio = data.trim();
    if (limpio && !limpio.startsWith("<")) {
      return { message: limpio, fieldErrors };
    }
    return {
      message: FALLBACK_POR_ESTADO[status] || "No fue posible completar la solicitud.",
      fieldErrors,
    };
  }

  if (data && typeof data === "object" && !Array.isArray(data)) {
    const principales = [];
    if (typeof data.detail === "string" && data.detail.trim()) {
      principales.push(data.detail.trim());
    } else if (typeof data.mensaje === "string" && data.mensaje.trim()) {
      principales.push(data.mensaje.trim());
    }
    if (Array.isArray(data.non_field_errors) && data.non_field_errors.length > 0) {
      principales.push(data.non_field_errors.join(" "));
    }

    for (const [campo, valor] of Object.entries(data)) {
      if (["detail", "mensaje", "non_field_errors"].includes(campo)) continue;
      fieldErrors[campo] = formatearValor(valor);
    }

    const resumenCampos = Object.entries(fieldErrors)
      .map(([campo, texto]) => `${campo}: ${texto}`)
      .join(" · ");

    if (principales.length > 0) {
      return { message: principales.join(" "), fieldErrors };
    }
    if (resumenCampos) {
      return { message: resumenCampos, fieldErrors };
    }
  }

  return {
    message: FALLBACK_POR_ESTADO[status] || "No fue posible completar la solicitud.",
    fieldErrors,
  };
}

function getCsrfToken() {
  const cookie = document.cookie
    .split("; ")
    .find((item) => item.startsWith("csrftoken="));

  return cookie
    ? decodeURIComponent(cookie.slice("csrftoken=".length))
    : csrfTokenFromResponse;
}

export async function apiRequest(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});
  const csrfToken = getCsrfToken();

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method) && csrfToken) {
    headers.set("X-CSRFToken", csrfToken);
  }
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      method,
      headers,
      credentials: "include",
    });
  } catch {
    throw new ApiError(
      "No fue posible conectar con el servidor. Verifica que Django esté activo.",
      0,
      null,
    );
  }

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (typeof data === "object" && data !== null && data.csrfToken) {
    csrfTokenFromResponse = data.csrfToken;
  }

  if (!response.ok) {
    const { message, fieldErrors } = extraerErrorApi(response.status, data);
    throw new ApiError(message, response.status, data, fieldErrors);
  }

  return data;
}

export async function initializeCsrf() {
  return apiRequest("/auth/csrf/");
}

export function getProfile() {
  return apiRequest("/auth/me/");
}
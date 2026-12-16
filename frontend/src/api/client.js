const API_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api").replace(
  /\/+$/,
  "",
);
let csrfTokenFromResponse = "";

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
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

  if (["POST", "PATCH", "DELETE"].includes(method) && csrfToken) {
    headers.set("X-CSRFToken", csrfToken);
  }
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    method,
    headers,
    credentials: "include",
  });
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (typeof data === "object" && data !== null && data.csrfToken) {
    csrfTokenFromResponse = data.csrfToken;
  }

  if (!response.ok) {
    const message =
      typeof data === "object" && data !== null
        ? data.detail || data.mensaje || "No fue posible completar la solicitud."
        : data || "No fue posible completar la solicitud.";
    throw new ApiError(message, response.status, data);
  }

  return data;
}

export async function initializeCsrf() {
  return apiRequest("/auth/csrf/");
}

export function getProfile() {
  return apiRequest("/auth/me/");
}

import { API_URL } from './config.js';

/** Error de una petición al backend; `message` es el `detail` legible que devuelve la API. */
export class ApiError extends Error {
  /**
   * @param {number} status Status HTTP (0 si no hubo respuesta).
   * @param {string} code Código estable del backend.
   * @param {string} detail Mensaje para mostrar al usuario.
   */
  constructor(status, code, detail) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Arma la URL con sus query params; omite vacíos y une los arrays con coma.
 * @param {string} path Ruta relativa a la API, p. ej. `/dashboard-data/`.
 * @param {Record<string, unknown>} [params]
 */
function buildUrl(path, params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    query.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  const search = query.toString();
  return `${API_URL}${path}${search ? `?${search}` : ''}`;
}

/**
 * GET a la API que devuelve el JSON o lanza `ApiError` con el mensaje del backend.
 * @param {string} path
 * @param {Record<string, unknown>} [params]
 */
export async function apiGet(path, params) {
  let response;
  try {
    response = await fetch(buildUrl(path, params));
  } catch {
    // fetch solo falla así sin respuesta (backend caído, red); el TypeError del navegador no es legible.
    throw new ApiError(0, 'network_error', 'No pudimos conectar con el servidor.');
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      response.status,
      body.code ?? 'http_error',
      body.detail ?? 'El servidor no pudo completar la petición.',
    );
  }
  return body;
}

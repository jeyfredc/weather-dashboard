import { API_URL } from './config.js';

/** Error de una petición al backend; `message` es el `detail` legible que devuelve la API. */
export class ApiError extends Error {
  /**
   * @param {number} status Status HTTP (0 si no hubo respuesta).
   * @param {string} code Código estable del backend.
   * @param {string} detail Mensaje para mostrar al usuario.
   * @param {string} [reference] Referencia para cruzar con el log (p. ej. `run_7c21`).
   */
  constructor(status, code, detail, reference) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.reference = reference;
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
 * Petición a la API que devuelve la respuesta si es OK o lanza `ApiError` con el mensaje del backend.
 * @param {string} path
 * @param {Record<string, unknown>} [params]
 * @param {RequestInit} [init]
 */
async function request(path, params, init) {
  let response;
  try {
    response = await fetch(buildUrl(path, params), init);
  } catch {
    // fetch solo falla así sin respuesta (backend caído, red); el TypeError del navegador no es legible.
    throw new ApiError(0, 'network_error', 'No pudimos conectar con el servidor.');
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(
      response.status,
      body.code ?? 'http_error',
      body.detail ?? 'El servidor no pudo completar la petición.',
      body.run_reference,
    );
  }
  return response;
}

/**
 * GET a la API que devuelve el JSON o lanza `ApiError`.
 * @param {string} path
 * @param {Record<string, unknown>} [params]
 */
export async function apiGet(path, params) {
  const response = await request(path, params);
  return response.json();
}

/**
 * POST con cuerpo JSON que devuelve el JSON de la respuesta o lanza `ApiError`.
 * @param {string} path
 * @param {unknown} body
 */
export async function apiPost(path, body) {
  const response = await request(path, undefined, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return response.json();
}

/**
 * Nombre del archivo de una cabecera `Content-Disposition: attachment; filename="..."`.
 * @param {string | null} header
 */
function attachmentFilename(header) {
  return header?.match(/filename="?([^";]+)"?/)?.[1] ?? 'descarga';
}

/**
 * Descarga un archivo de la API y lo guarda con el nombre que manda el backend.
 * @param {string} path
 * @param {Record<string, unknown>} [params]
 * @returns {Promise<{ blob: Blob, filename: string }>}
 */
export async function apiDownload(path, params) {
  const response = await request(path, params);
  const blob = await response.blob();
  const filename = attachmentFilename(response.headers.get('Content-Disposition'));
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  link.click();
  URL.revokeObjectURL(url);
  return { blob, filename };
}

/** URL base de la API REST del backend (pública: se incrusta en el bundle). */
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api';

/** URL del WebSocket de lecturas nuevas (`weather.created`). */
export const WS_URL = resolveWebSocketUrl(
  import.meta.env.VITE_WS_URL ?? 'ws://localhost:8000/ws/weather/',
);

/**
 * Convierte una ruta relativa (`/ws/weather/`, la del deploy de un solo origen) en una URL
 * absoluta del host actual, con `wss` si la página va por HTTPS.
 * @param {string} url URL absoluta o ruta que empieza por `/`.
 * @returns {string}
 */
function resolveWebSocketUrl(url) {
  if (!url.startsWith('/')) return url;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${url}`;
}

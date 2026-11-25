import dayjs from 'dayjs';
import 'dayjs/locale/es';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTime);
dayjs.locale('es');

const decimalFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });

/**
 * Número con un decimal como máximo y coma decimal: 27,4.
 * @param {number} value
 */
export function formatNumber(value) {
  return decimalFormat.format(value);
}

/**
 * Hora local de una fecha ISO: "10:17".
 * @param {string | number} value ISO 8601 o milisegundos.
 */
export function formatTime(value) {
  return dayjs(value).format('HH:mm');
}

/**
 * Fecha y hora cortas: "hoy 14:05", "ayer 21:10" o "20 nov 08:00".
 * @param {string} value ISO 8601.
 */
export function formatDateTime(value) {
  const date = dayjs(value);
  if (date.isSame(dayjs(), 'day')) return `hoy ${date.format('HH:mm')}`;
  if (date.isSame(dayjs().subtract(1, 'day'), 'day')) return `ayer ${date.format('HH:mm')}`;
  return date.format('D MMM HH:mm');
}

/**
 * Tiempo transcurrido: "hace 25 minutos".
 * @param {string} value ISO 8601.
 */
export function formatRelative(value) {
  return dayjs(value).fromNow();
}

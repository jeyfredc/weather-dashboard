import dayjs from 'dayjs';
import { apiDownload, apiGet } from '../../shared/http.js';

const DEFAULT_EXPORT_DAYS = 31;

/**
 * Ciudades que pide el filtro de la tabla: las dos, solo la A o solo la B.
 * @param {[string, string]} cities
 * @param {'both' | 'A' | 'B'} cityFilter
 */
export function filteredCities(cities, cityFilter) {
  if (cityFilter === 'A') return [cities[0]];
  if (cityFilter === 'B') return [cities[1]];
  return cities;
}

/**
 * Página del histórico guardado en PostgreSQL.
 * @param {[string, string]} cities Ciudades A y B.
 * @param {{ cityFilter: 'both' | 'A' | 'B', dateRange: [string, string] | null }} filters
 * @param {number} page
 * @param {number} pageSize
 * @returns {Promise<import('../../shared/types.js').HistoryPage>}
 */
export function fetchWeatherHistory(cities, { cityFilter, dateRange }, page, pageSize) {
  return apiGet('/weather/', {
    cities: filteredCities(cities, cityFilter),
    date_from: dateRange?.[0],
    date_to: dateRange?.[1],
    page,
    page_size: pageSize,
  });
}

/**
 * Rango que se exporta: el elegido o, si no hay, los últimos 31 días (el máximo del backend).
 * Los días son UTC, como los interpreta el backend.
 * @param {[string, string] | null} dateRange
 * @returns {[string, string]}
 */
export function exportRange(dateRange) {
  if (dateRange) return dateRange;
  const today = new Date().toISOString().slice(0, 10);
  return [
    dayjs(today)
      .subtract(DEFAULT_EXPORT_DAYS - 1, 'day')
      .format('YYYY-MM-DD'),
    today,
  ];
}

/**
 * Cuenta las filas de datos de un CSV (sin la cabecera).
 * @param {Blob} blob
 */
async function countCsvRows(blob) {
  const lines = (await blob.text()).split(/\r?\n/).filter(Boolean);
  return Math.max(0, lines.length - 1);
}

/**
 * Descarga el CSV de las ciudades y el rango activos.
 * @param {[string, string]} cities Ciudades A y B.
 * @param {{ cityFilter: 'both' | 'A' | 'B', dateRange: [string, string] | null }} filters
 * @returns {Promise<{ filename: string, rows: number }>}
 */
export async function exportWeatherCsv(cities, { cityFilter, dateRange }) {
  const [dateFrom, dateTo] = exportRange(dateRange);
  const { blob, filename } = await apiDownload('/weather/export/', {
    cities: filteredCities(cities, cityFilter),
    date_from: dateFrom,
    date_to: dateTo,
  });
  return { filename, rows: await countCsvRows(blob) };
}

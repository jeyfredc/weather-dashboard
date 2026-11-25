import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { exportWeatherCsv, fetchWeatherHistory } from './api.js';

/**
 * Query keys del histórico. Guardan las dos ciudades y el filtro (no solo las ciudades pedidas)
 * para que cambiar B invalide también la vista "solo A" y no se mezclen pares distintos.
 */
export const historyKeys = {
  all: ['history'],
  page: (cities, { cityFilter, dateRange }, page, pageSize) => [
    'history',
    { cities, cityFilter, dateFrom: dateRange?.[0], dateTo: dateRange?.[1], page, pageSize },
  ],
};

/**
 * Página del histórico del par actual. Conserva la página anterior mientras carga la nueva
 * (`isPlaceholderData`), para atenuar las filas en lugar de vaciar la tabla.
 * @param {[string, string]} cities
 * @param {{ cityFilter: 'both' | 'A' | 'B', dateRange: [string, string] | null }} filters
 * @param {number} page
 * @param {number} pageSize
 */
export function useWeatherHistory(cities, filters, page, pageSize) {
  return useQuery({
    queryKey: historyKeys.page(cities, filters, page, pageSize),
    queryFn: () => fetchWeatherHistory(cities, filters, page, pageSize),
    placeholderData: keepPreviousData,
  });
}

/** Descarga del CSV; recibe `{ cities, filters }` con el par y los filtros activos. */
export function useExportCsv() {
  return useMutation({
    mutationFn: ({ cities, filters }) => exportWeatherCsv(cities, filters),
  });
}

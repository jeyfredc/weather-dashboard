import { useQuery } from '@tanstack/react-query';
import { fetchDashboardData } from './api.js';

const FALLBACK_REFETCH_MS = 60_000;

/** Query keys del dashboard; las dos ciudades van siempre, en orden A, B. */
export const dashboardKeys = {
  all: ['dashboard'],
  comparison: (cities, hours) => ['dashboard', { cities, hours }],
};

/**
 * Datos de comparación del par de ciudades elegido.
 * Sin `placeholderData`: al cambiar el par queda `isPending` y se ven skeletons.
 * Si alguna ciudad está en `db_fallback` se reintenta cada minuto hasta que OpenWeather responda.
 * @param {[string, string]} cities Ciudades en posición A y B.
 * @param {number} hours Ventana de la serie, en horas.
 */
export function useDashboardData(cities, hours) {
  return useQuery({
    queryKey: dashboardKeys.comparison(cities, hours),
    queryFn: () => fetchDashboardData(cities, hours),
    enabled: cities.every(Boolean),
    refetchInterval: (query) =>
      query.state.data?.cities.some((city) => city.source === 'db_fallback')
        ? FALLBACK_REFETCH_MS
        : false,
  });
}

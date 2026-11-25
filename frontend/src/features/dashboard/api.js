import { apiGet } from '../../shared/http.js';

/**
 * Pide al backend lectura actual, origen, serie y resumen de las dos ciudades.
 * @param {[string, string]} cities Ciudades en posición A y B.
 * @param {number} hours Ventana de la serie, en horas.
 * @returns {Promise<import('../../shared/types.js').DashboardData>}
 */
export function fetchDashboardData(cities, hours) {
  return apiGet('/dashboard-data/', { cities, hours });
}

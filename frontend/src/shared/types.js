/**
 * Tipos del dominio compartidos por las features (solo JSDoc).
 *
 * @typedef {'A' | 'B'} Slot
 * @typedef {'cache' | 'api' | 'first_fetch' | 'db_fallback'} WeatherSource
 *
 * @typedef {object} WeatherReading
 * @property {number} [id]
 * @property {number} temperature °C
 * @property {number} humidity %
 * @property {number} wind_speed m/s
 * @property {string} timestamp ISO 8601 UTC
 *
 * @typedef {object} WeatherSummary
 * @property {number} avg_temperature
 * @property {number} min_temperature
 * @property {number} max_temperature
 * @property {number} count
 *
 * @typedef {object} CityError
 * @property {string} code
 * @property {string} detail
 * @property {string} reference
 *
 * @typedef {object} CityResult
 * @property {Slot} slot
 * @property {string} city
 * @property {'ok' | 'error'} status
 * @property {WeatherSource} [source]
 * @property {string} [observed_at]
 * @property {WeatherReading} [current]
 * @property {WeatherSummary} [summary]
 * @property {WeatherReading[]} [series]
 * @property {CityError} [error]
 *
 * @typedef {object} DashboardData
 * @property {CityResult[]} cities
 * @property {string} generated_at
 */
export {};

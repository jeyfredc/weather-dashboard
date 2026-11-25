import { formatNumber } from '../../shared/format.js';

/**
 * Métricas que se comparan, con su etiqueta y unidad.
 * @type {{ key: 'temperature' | 'humidity' | 'wind_speed', label: string, unit: string }[]}
 */
export const METRICS = [
  { key: 'temperature', label: 'Temperatura', unit: '°C' },
  { key: 'humidity', label: 'Humedad', unit: '%' },
  { key: 'wind_speed', label: 'Viento', unit: 'm/s' },
];

/**
 * Valor de una métrica con su unidad: "27,4 °C".
 * @param {number} value
 * @param {(typeof METRICS)[number]} metric
 */
export function formatMetric(value, metric) {
  return `${formatNumber(value)} ${metric.unit}`;
}

import { formatNumber } from '../../shared/format.js';

/**
 * Métricas que se comparan, con su etiqueta, unidad y el tope de la escala de las barras.
 * El tope es fijo para que el largo de una barra signifique lo mismo entre pares de ciudades.
 * @type {{
 *   key: 'temperature' | 'humidity' | 'wind_speed',
 *   label: string,
 *   unit: string,
 *   scaleMax: number,
 * }[]}
 */
export const METRICS = [
  { key: 'temperature', label: 'Temperatura', unit: '°C', scaleMax: 35 },
  { key: 'humidity', label: 'Humedad', unit: '%', scaleMax: 100 },
  { key: 'wind_speed', label: 'Viento', unit: 'm/s', scaleMax: 6 },
];

/**
 * Valor de una métrica con su unidad: "27,4 °C".
 * @param {number} value
 * @param {(typeof METRICS)[number]} metric
 */
export function formatMetric(value, metric) {
  return `${formatNumber(value)} ${metric.unit}`;
}

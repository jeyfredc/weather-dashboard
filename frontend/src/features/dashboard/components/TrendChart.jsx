import { Flex, Segmented, Typography, theme } from 'antd';
import { useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDateTime, formatTime } from '../../../shared/format.js';
import { slotColors } from '../../../shared/slotColors.js';
import { METRICS, formatMetric } from '../metrics.js';

const HOUR_MS = 3_600_000;
const TICK_COUNT = 5;

/**
 * Marcas del eje X repartidas en la ventana. Con escala de tiempo, Recharts solo marca
 * los instantes con datos, y con una o dos lecturas el eje quedaría casi vacío.
 * @param {number} start
 * @param {number} end
 */
function timeTicks(start, end) {
  const step = (end - start) / (TICK_COUNT - 1);
  return Array.from({ length: TICK_COUNT }, (_, index) => start + index * step);
}

/**
 * Une las series de A y B en filas `{ time, A, B }` ordenadas, que es lo que espera Recharts.
 * Cada fila trae solo la ciudad que midió en ese instante; `connectNulls` une los puntos.
 * @param {import('../../../shared/types.js').CityResult[]} results
 * @param {string} metricKey
 */
function buildTrendRows(results, metricKey) {
  return results
    .filter((result) => result.status === 'ok')
    .flatMap((result) =>
      result.series.map((point) => ({
        time: Date.parse(point.timestamp),
        [result.slot]: point[metricKey],
      })),
    )
    .sort((first, second) => first.time - second.time);
}

/**
 * Serie de las últimas horas de A y B para la métrica elegida.
 * B va en línea discontinua para distinguirla también sin color; una ciudad en respaldo
 * muestra sombreado el tramo sin datos nuevos.
 * @param {{
 *   results: import('../../../shared/types.js').CityResult[],
 *   generatedAt: string,
 *   hours: number,
 *   height: number,
 * }} props
 */
export function TrendChart({ results, generatedAt, hours, height }) {
  const [metricKey, setMetricKey] = useState('temperature');
  const { token } = theme.useToken();
  const colors = slotColors(token);
  const metric = METRICS.find((item) => item.key === metricKey);

  const end = Date.parse(generatedAt);
  const start = end - hours * HOUR_MS;
  const rows = buildTrendRows(results, metricKey);
  const fallbackCities = results.filter((result) => result.source === 'db_fallback');
  const sparseCities = results.filter(
    (result) => result.status === 'ok' && result.series.length < 2,
  );

  return (
    <Flex vertical gap="small">
      <Flex justify="space-between" align="center" wrap gap="small">
        <Typography.Text strong>Últimas {hours} h</Typography.Text>
        <Segmented
          size="small"
          value={metricKey}
          onChange={setMetricKey}
          options={METRICS.map((item) => ({ value: item.key, label: item.label }))}
        />
      </Flex>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            domain={[start, end]}
            ticks={timeTicks(start, end)}
            tickFormatter={formatTime}
            fontSize={12}
          />
          <YAxis domain={['auto', 'auto']} unit={` ${metric.unit}`} width={64} fontSize={12} />
          <Tooltip
            labelFormatter={(time) => formatDateTime(new Date(time).toISOString())}
            formatter={(value) => formatMetric(value, metric)}
          />
          <Legend />
          {fallbackCities.map((result) => (
            <ReferenceArea
              key={result.slot}
              x1={Math.max(Date.parse(result.observed_at), start)}
              x2={end}
              fill={token.colorWarning}
              fillOpacity={0.12}
              label={{
                value: `sin datos desde ${formatTime(result.observed_at)}`,
                position: 'insideTopRight',
                fontSize: 12,
                fill: token.colorWarningText,
              }}
            />
          ))}
          {results.map((result) => (
            <Line
              key={result.slot}
              dataKey={result.slot}
              name={result.status === 'ok' ? result.city : `${result.city} · sin datos`}
              stroke={colors[result.slot]}
              strokeWidth={2}
              strokeDasharray={result.slot === 'B' ? '6 3' : undefined}
              dot={{ r: 3, fill: colors[result.slot] }}
              legendType="plainline"
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      {sparseCities.map((result) => (
        <Typography.Text type="secondary" key={result.slot}>
          {result.city}: se necesitan al menos 2 lecturas para dibujar la serie; aparecerá sola
          cuando lleguen datos.
        </Typography.Text>
      ))}
    </Flex>
  );
}

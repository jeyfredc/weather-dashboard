import { Flex, Grid, Segmented, Typography, theme } from 'antd';
import { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLiveStore } from '../../../realtime/useLiveStore.js';
import { sameCity } from '../../../shared/cities.js';
import { formatDateTime } from '../../../shared/format.js';
import { slotColors } from '../../../shared/slotColors.js';
import { TONES } from '../../../shared/theme.js';
import { METRICS, formatMetric } from '../metrics.js';
import { Panel } from '../../../shared/Panel.jsx';

const HOUR_MS = 3_600_000;
const B_DASH = '7 4';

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
 * Marcas del eje X repartidas en la ventana. Con escala de tiempo, Recharts solo marca
 * los instantes con datos, y con una o dos lecturas el eje quedaría casi vacío.
 * @param {number} start
 * @param {number} end
 * @param {number} count
 */
function timeTicks(start, end, count) {
  const step = (end - start) / (count - 1);
  return Array.from({ length: count }, (_, index) => start + index * step);
}

/**
 * Etiqueta relativa de una marca del eje: "−18 h" o "ahora".
 * @param {number} time
 * @param {number} end
 */
function relativeTick(time, end) {
  const hoursAgo = Math.round((end - time) / HOUR_MS);
  return hoursAgo === 0 ? 'ahora' : `−${hoursAgo} h`;
}

/**
 * Nota bajo el gráfico: ciudades con menos de 2 lecturas y tramos sin datos por respaldo.
 * @param {import('../../../shared/types.js').CityResult[]} results
 */
function chartNotes(results) {
  return results.flatMap((result) => {
    if (result.status !== 'ok') return [];
    const notes = [];
    if (result.series.length < 2) {
      notes.push(
        `${result.city} tiene ${result.series.length} lectura: la serie aparecerá con más datos.`,
      );
    }
    if (result.source === 'db_fallback') {
      notes.push(
        `Tramo sombreado: sin lecturas nuevas de ${result.city} desde ${formatDateTime(result.observed_at)}.`,
      );
    }
    return notes;
  });
}

/**
 * Punto final de una serie; con anillo cuando la lectura acaba de llegar por WebSocket.
 * @param {{ cx: number, cy: number, color: string, highlighted: boolean }} props
 */
function LastPoint({ cx, cy, color, highlighted }) {
  return (
    <g>
      {highlighted && <circle cx={cx} cy={cy} r={10} fill={color} fillOpacity={0.2} />}
      <circle
        cx={cx}
        cy={cy}
        r={highlighted ? 6 : 5}
        fill={color}
        stroke="#fff"
        strokeWidth={highlighted ? 2 : 0}
      />
    </g>
  );
}

/**
 * Serie de las últimas horas de A y B para la métrica elegida.
 * B va en línea discontinua para distinguirla también sin color; el punto final es la
 * última lectura, y una ciudad en respaldo muestra sombreado el tramo sin datos nuevos.
 * @param {{
 *   results: import('../../../shared/types.js').CityResult[],
 *   generatedAt: string,
 *   hours: number,
 * }} props
 */
export function TrendChart({ results, generatedAt, hours }) {
  const [metricKey, setMetricKey] = useState('temperature');
  const { token } = theme.useToken();
  const isDesktop = Grid.useBreakpoint().md;
  const colors = slotColors(token);
  const metric = METRICS.find((item) => item.key === metricKey);

  const end = Date.parse(generatedAt);
  const start = end - hours * HOUR_MS;
  const rows = buildTrendRows(results, metricKey);
  const lastRowIndex = Object.fromEntries(
    results.map((result) => [result.slot, rows.findLastIndex((row) => result.slot in row)]),
  );
  const notes = chartNotes(results);
  const newReadings = useLiveStore((s) => s.newReadings);
  const isNew = (result) => newReadings.some((reading) => sameCity(reading.city, result.city));

  const metricSelector = (
    <Segmented
      value={metricKey}
      onChange={setMetricKey}
      block={!isDesktop}
      options={METRICS.map((item) => ({
        value: item.key,
        label: <span style={{ fontSize: isDesktop ? 14 : 13 }}>{item.label}</span>,
      }))}
      style={isDesktop ? { marginLeft: 'auto' } : { width: '100%' }}
    />
  );

  const legend = (
    <Flex gap={16} wrap style={{ fontSize: isDesktop ? 13 : 12 }}>
      {results.map((result) => (
        <Flex align="center" gap={6} key={result.slot}>
          <span
            aria-hidden="true"
            style={{
              width: 14,
              borderTop: `3px ${result.slot === 'B' ? 'dashed' : 'solid'} ${colors[result.slot]}`,
            }}
          />
          {result.city}
          {result.status === 'error' && ' · sin datos'}
          {!isDesktop && result.slot === 'B' && result.status === 'ok' && ' (discontinua)'}
        </Flex>
      ))}
      <Typography.Text type="secondary" style={{ marginLeft: 'auto', fontSize: 'inherit' }}>
        Unidad: {metric.unit}
      </Typography.Text>
    </Flex>
  );

  return (
    <Panel
      title={isDesktop ? `Serie temporal · últimas ${hours} h` : `Serie temporal · ${hours} h`}
      extra={isDesktop && metricSelector}
    >
      {!isDesktop && metricSelector}
      {isDesktop && legend}
      <ResponsiveContainer width="100%" height={isDesktop ? 240 : 190}>
        <LineChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={token.colorBorderSecondary} />
          <XAxis
            dataKey="time"
            type="number"
            scale="time"
            domain={[start, end]}
            ticks={timeTicks(start, end, isDesktop ? 5 : 3)}
            tickFormatter={(time) => relativeTick(time, end)}
            stroke={token.colorBorder}
            tick={{ fill: token.colorTextSecondary, fontSize: 11 }}
          />
          <YAxis
            domain={['auto', 'auto']}
            tickCount={3}
            width={40}
            axisLine={false}
            tickLine={false}
            tick={{ fill: token.colorTextSecondary, fontSize: 11 }}
          />
          <Tooltip
            labelFormatter={(time) => `${formatDateTime(new Date(time).toISOString())}`}
            formatter={(value) => formatMetric(value, metric)}
          />
          {results
            .filter((result) => result.source === 'db_fallback')
            .map((result) => (
              <ReferenceArea
                key={result.slot}
                x1={Math.max(Date.parse(result.observed_at), start)}
                x2={end}
                fill={TONES.warning.bg}
                fillOpacity={1}
                label={{ value: 'sin datos', fontSize: 11, fill: TONES.warning.text }}
              />
            ))}
          {results.map((result) => (
            <Line
              key={result.slot}
              dataKey={result.slot}
              name={result.city}
              stroke={colors[result.slot]}
              strokeWidth={2.5}
              strokeDasharray={result.slot === 'B' ? B_DASH : undefined}
              dot={({ key, cx, cy, index }) =>
                index === lastRowIndex[result.slot] ? (
                  <LastPoint
                    key={key}
                    cx={cx}
                    cy={cy}
                    color={colors[result.slot]}
                    highlighted={isNew(result)}
                  />
                ) : (
                  <g key={key} />
                )
              }
              activeDot={{ r: 5 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      {notes.length > 0 && (
        <Typography.Paragraph
          style={{
            margin: 0,
            padding: '8px 10px',
            borderRadius: token.borderRadius,
            background: token.colorBgLayout,
            fontSize: isDesktop ? 13 : 12,
          }}
        >
          {notes.join(' ')}
        </Typography.Paragraph>
      )}
      {!isDesktop && legend}
      {isDesktop && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          El punto final es la última lectura; con anillo, si acaba de llegar. La ciudad B va en
          línea discontinua para distinguirla sin depender del color.
        </Typography.Text>
      )}
    </Panel>
  );
}

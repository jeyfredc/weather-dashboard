import { Flex, Grid, Segmented, Typography, theme } from 'antd';
import dayjs from 'dayjs';
import { EffectScatterChart, LineChart, ScatterChart } from 'echarts/charts';
import {
  DataZoomInsideComponent,
  DataZoomSliderComponent,
  GridComponent,
  MarkAreaComponent,
  TooltipComponent,
} from 'echarts/components';
import { format, init, use as registerEChartsModules } from 'echarts/core';
import { AxisBreak } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveStore } from '../../../realtime/useLiveStore.js';
import { sameCity } from '../../../shared/cities.js';
import { formatDateTime, formatNumber, formatTime } from '../../../shared/format.js';
import { slotColors } from '../../../shared/slotColors.js';
import { TONES } from '../../../shared/theme.js';
import { METRICS, formatMetric } from '../metrics.js';
import { Panel } from '../../../shared/Panel.jsx';

// Solo los módulos que usa la serie, para no cargar ECharts completo en el bundle.
registerEChartsModules([
  LineChart,
  ScatterChart,
  EffectScatterChart,
  GridComponent,
  TooltipComponent,
  DataZoomInsideComponent,
  DataZoomSliderComponent,
  MarkAreaComponent,
  AxisBreak,
  CanvasRenderer,
]);

const HOUR_MS = 3_600_000;
const B_DASH = [7, 4];
// Dos lecturas de A y B que llegan en la misma consulta difieren en segundos; más de esto
// ya no es "el mismo momento" y la diferencia entre ciudades no tendría sentido.
const SAME_MOMENT_MS = 30 * 60_000;

/**
 * Puntos `[tiempo, valor]` de una ciudad para la métrica elegida.
 * @param {import('../../../shared/types.js').CityResult} result
 * @param {string} metricKey
 */
function seriesPoints(result, metricKey) {
  return result.series.map((point) => [Date.parse(point.timestamp), point[metricKey]]);
}

/**
 * Hueco mínimo sin lecturas que se comprime en el eje: 2 h, o 1/12 de la ventana si es mayor,
 * para que en 7 días no se corte cada noche sin consultas.
 * @param {number} hours
 */
function breakThreshold(hours) {
  return Math.max(2 * HOUR_MS, (hours * HOUR_MS) / 12);
}

/**
 * Cortes del eje X: tramos sin lecturas de ninguna de las dos ciudades, incluido el inicio de
 * la ventana antes de la primera lectura. El tramo final no se corta: ahí va el sombreado de
 * respaldo y "ahora" debe quedar a la vista.
 * @param {number[]} times Instantes con lectura de A o B, ordenados.
 * @param {number} start Inicio de la ventana.
 * @param {number} hours
 */
function emptyStretches(times, start, hours) {
  const threshold = breakThreshold(hours);
  const edges = [start, ...times];
  return edges
    .slice(1)
    .flatMap((time, index) =>
      time - edges[index] > threshold ? [{ start: edges[index], end: time, gap: '3%' }] : [],
    );
}

/**
 * Etiqueta de una marca del eje: hora, con fecha si la ventana pasa de un día. En un corte,
 * el inicio lleva "03:27–11:54" y el final va vacío para no repetirla.
 * @param {number} value
 * @param {{ break?: { type: 'start' | 'end', start: number, end: number } } | undefined} extra
 * @param {number} hours
 */
function axisLabel(value, extra, hours) {
  if (extra?.break) {
    return extra.break.type === 'start'
      ? `${formatTime(extra.break.start)}–${formatTime(extra.break.end)}`
      : '';
  }
  return hours > 24 ? dayjs(value).format('D MMM HH:mm') : formatTime(value);
}

/**
 * Contenido del tooltip: valor de cada ciudad en ese instante y, si midieron a la vez,
 * la diferencia A − B. Los nombres se escapan porque la ciudad la escribe el usuario.
 * @param {{ seriesType: string, seriesName: string, marker: string, value: [number, number] }[]} params
 * @param {(typeof METRICS)[number]} metric
 */
function tooltipContent(params, metric) {
  const readings = params.filter((param) => param.seriesType === 'line');
  if (readings.length === 0) return '';
  const rows = readings.map(
    ({ marker, seriesName, value }) =>
      `${marker}${format.encodeHTML(seriesName)}: <b>${formatMetric(value[1], metric)}</b> · ${formatTime(value[0])}`,
  );
  const [first, second] = readings;
  if (second && Math.abs(first.value[0] - second.value[0]) <= SAME_MOMENT_MS) {
    const difference = first.value[1] - second.value[1];
    const sign = difference > 0 ? '+' : '';
    rows.push(`Diferencia A − B: <b>${sign}${formatNumber(difference)} ${metric.unit}</b>`);
  }
  return [formatDateTime(new Date(readings[0].value[0]).toISOString()), ...rows].join('<br>');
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
 * Series de ECharts de una ciudad: la línea (B discontinua), el tramo de respaldo sombreado y
 * el punto final, que late cuando la lectura acaba de llegar por WebSocket.
 * @param {import('../../../shared/types.js').CityResult} result
 * @param {{ metricKey: string, color: string, isNew: boolean, start: number, end: number }} options
 */
function citySeries(result, { metricKey, color, isNew, start, end }) {
  const points = seriesPoints(result, metricKey);
  const fallbackArea = result.source === 'db_fallback' && {
    silent: true,
    itemStyle: { color: TONES.warning.bg },
    label: { color: TONES.warning.text, fontSize: 11, position: 'insideTop' },
    data: [
      [
        { name: 'sin datos', xAxis: Math.max(Date.parse(result.observed_at), start) },
        { xAxis: end },
      ],
    ],
  };
  return [
    {
      type: 'line',
      name: result.city,
      data: points,
      showSymbol: false,
      color,
      lineStyle: { width: 2.5, type: result.slot === 'B' ? B_DASH : 'solid' },
      emphasis: { disabled: true },
      ...(fallbackArea && { markArea: fallbackArea }),
    },
    {
      type: isNew ? 'effectScatter' : 'scatter',
      name: result.city,
      data: points.slice(-1),
      symbolSize: isNew ? 12 : 10,
      color,
      itemStyle: { borderColor: '#fff', borderWidth: isNew ? 2 : 0 },
      rippleEffect: { scale: 3, brushType: 'fill' },
      silent: true,
      z: 3,
    },
  ];
}

/**
 * Opción completa de ECharts para la serie de A y B.
 * @param {{
 *   results: import('../../../shared/types.js').CityResult[],
 *   metric: (typeof METRICS)[number],
 *   start: number,
 *   end: number,
 *   hours: number,
 *   isDesktop: boolean,
 *   token: import('antd').GlobalToken,
 *   isNew: (result: import('../../../shared/types.js').CityResult) => boolean,
 * }} params
 */
function trendOption({ results, metric, start, end, hours, isDesktop, token, isNew }) {
  const colors = slotColors(token);
  const cities = results.filter((result) => result.status === 'ok');
  const times = [
    ...new Set(
      cities.flatMap((result) => result.series.map((point) => Date.parse(point.timestamp))),
    ),
  ].sort((first, second) => first - second);
  const axisText = { color: token.colorTextSecondary, fontSize: 11 };

  return {
    animationDuration: 300,
    textStyle: { fontFamily: token.fontFamily },
    grid: { top: 16, right: 16, bottom: isDesktop ? 48 : 8, left: 4 },
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: { type: 'line', lineStyle: { color: token.colorBorder } },
      formatter: (params) => tooltipContent(params, metric),
    },
    xAxis: {
      type: 'time',
      min: start,
      max: end,
      splitNumber: isDesktop ? 6 : 3,
      axisLine: { lineStyle: { color: token.colorBorder } },
      axisLabel: {
        ...axisText,
        hideOverlap: true,
        formatter: (value, _index, extra) => axisLabel(value, extra, hours),
      },
      splitLine: { show: false },
      breaks: emptyStretches(times, start, hours),
      breakArea: {
        expandOnClick: true,
        zigzagAmplitude: 3,
        itemStyle: { color: token.colorBgLayout, borderColor: token.colorBorder },
      },
      // Con el valor por defecto ('auto') ECharts desplaza las etiquetas de cortes vecinos y
      // alguna acaba fuera del eje; hideOverlap ya oculta las que no caben.
      breakLabelLayout: { moveOverlap: false },
    },
    yAxis: {
      type: 'value',
      scale: true,
      splitNumber: 3,
      axisLabel: axisText,
      splitLine: { lineStyle: { color: token.colorBorderSecondary } },
    },
    // En móvil no hay zoom: arrastrar sobre el gráfico debe seguir desplazando la página.
    dataZoom: isDesktop
      ? [
          { type: 'inside', zoomOnMouseWheel: 'ctrl', moveOnMouseMove: true },
          {
            type: 'slider',
            height: 18,
            bottom: 6,
            showDetail: false,
            borderColor: token.colorBorderSecondary,
            fillerColor: 'rgba(36, 89, 214, 0.12)',
          },
        ]
      : [],
    series: cities.flatMap((result) =>
      citySeries(result, {
        metricKey: metric.key,
        color: colors[result.slot],
        isNew: isNew(result),
        start,
        end,
      }),
    ),
  };
}

/**
 * Monta una instancia de ECharts en el `div` devuelto, la ajusta al ancho del contenedor y
 * le aplica `option` cada vez que cambia. Al reemplazar solo las series se conserva el zoom
 * que eligió el usuario cuando llegan datos nuevos.
 * @param {object} option
 * @returns {import('react').RefObject<HTMLDivElement>}
 */
function useEChart(option) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const chart = init(containerRef.current);
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(containerRef.current);
    chartRef.current = chart;
    return () => {
      observer.disconnect();
      chart.dispose();
    };
  }, []);

  useEffect(() => {
    chartRef.current.setOption(option, { replaceMerge: ['series', 'dataZoom'] });
  }, [option]);

  return containerRef;
}

/**
 * Serie de las últimas horas de A y B para la métrica elegida, con ECharts.
 * Los tramos largos sin lecturas se comprimen en el eje (clic para expandirlos), en escritorio
 * hay zoom y barra deslizante, y el tooltip compara las dos ciudades en el mismo instante.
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
  const newReadings = useLiveStore((s) => s.newReadings);

  const option = useMemo(() => {
    const end = Date.parse(generatedAt);
    const isNew = (result) => newReadings.some((reading) => sameCity(reading.city, result.city));
    return trendOption({
      results,
      metric,
      start: end - hours * HOUR_MS,
      end,
      hours,
      isDesktop,
      token,
      isNew,
    });
  }, [results, metric, generatedAt, hours, isDesktop, token, newReadings]);
  const chartRef = useEChart(option);
  const notes = chartNotes(results);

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
      <div
        ref={chartRef}
        role="img"
        aria-label={`Serie de ${metric.label.toLowerCase()} de ${results.map((result) => result.city).join(' y ')}`}
        style={{ width: '100%', height: isDesktop ? 280 : 200 }}
      />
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
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {isDesktop
          ? 'Los tramos largos sin lecturas se comprimen en el eje: haz clic en uno para expandirlo. Arrastra para desplazarte y usa Ctrl + rueda o la barra inferior para hacer zoom. La ciudad B va en línea discontinua; el punto final es la última lectura y late si acaba de llegar.'
          : 'Los tramos largos sin lecturas se comprimen en el eje; tócalos para expandirlos.'}
      </Typography.Text>
    </Panel>
  );
}

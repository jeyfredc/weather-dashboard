import { Grid, Typography, theme } from 'antd';
import { format } from 'echarts/core';
import { useMemo } from 'react';
import { formatNumber } from '../../../shared/format.js';
import { slotColors } from '../../../shared/slotColors.js';
import { useEChart } from '../../../shared/useEChart.js';
import { METRICS, formatMetric } from '../metrics.js';
import { Panel } from '../../../shared/Panel.jsx';

const TITLE_HEIGHT = 22;

/**
 * Valor actual de una ciudad para la métrica, o null si la ciudad está en error.
 * @param {import('../../../shared/types.js').CityResult} result
 * @param {string} metricKey
 */
function currentValue(result, metricKey) {
  return result.status === 'ok' ? result.current[metricKey] : null;
}

/**
 * Bloque de una métrica: su título, su rejilla, sus ejes con escala propia y su serie de barras.
 * La escala es fija por métrica (se amplía si un valor la supera) para que el largo de una
 * barra signifique lo mismo al cambiar de par de ciudades.
 * @param {(typeof METRICS)[number]} metric
 * @param {number} index Posición del bloque, de arriba abajo.
 * @param {{
 *   results: import('../../../shared/types.js').CityResult[],
 *   blockHeight: number,
 *   isDesktop: boolean,
 *   token: import('antd').GlobalToken,
 * }} context
 */
function metricBlock(metric, index, { results, blockHeight, isDesktop, token }) {
  const colors = slotColors(token);
  const values = results.map((result) => currentValue(result, metric.key));
  const top = index * blockHeight;
  return {
    title: {
      text: `${metric.label} (${metric.unit})`,
      top,
      left: 0,
      textStyle: { fontSize: isDesktop ? 13 : 12, fontWeight: 600, color: token.colorText },
    },
    grid: {
      top: top + TITLE_HEIGHT,
      height: blockHeight - TITLE_HEIGHT - 10,
      left: isDesktop ? 96 : 0,
      right: 48,
    },
    xAxis: {
      gridIndex: index,
      type: 'value',
      min: 0,
      max: Math.max(metric.scaleMax, ...values.filter((value) => value !== null)),
      show: false,
    },
    yAxis: {
      gridIndex: index,
      type: 'category',
      inverse: true,
      data: results.map((result) => result.city),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        show: isDesktop,
        width: 88,
        overflow: 'truncate',
        fontSize: 13,
        color: token.colorText,
      },
    },
    series: {
      type: 'bar',
      name: metric.label,
      xAxisIndex: index,
      yAxisIndex: index,
      barWidth: isDesktop ? 16 : 14,
      showBackground: true,
      backgroundStyle: { color: token.colorFillSecondary, borderRadius: 4 },
      itemStyle: { borderRadius: 4 },
      data: results.map((result, position) => ({
        value: values[position] ?? 0,
        itemStyle: { color: colors[result.slot] },
        label: { formatter: values[position] === null ? '—' : formatNumber(values[position]) },
      })),
      label: {
        show: true,
        position: 'right',
        fontSize: 13,
        fontWeight: 600,
        color: token.colorText,
      },
      tooltip: {
        formatter: ({ dataIndex }) =>
          `${format.encodeHTML(results[dataIndex].city)}: <b>${
            values[dataIndex] === null ? 'sin datos' : formatMetric(values[dataIndex], metric)
          }</b>`,
      },
    },
  };
}

/**
 * Opción de ECharts con un bloque por métrica apilado verticalmente.
 * @param {{
 *   results: import('../../../shared/types.js').CityResult[],
 *   blockHeight: number,
 *   isDesktop: boolean,
 *   token: import('antd').GlobalToken,
 * }} context
 */
function barsOption(context) {
  const blocks = METRICS.map((metric, index) => metricBlock(metric, index, context));
  return {
    animationDurationUpdate: 600,
    textStyle: { fontFamily: context.token.fontFamily },
    tooltip: { trigger: 'item', confine: true },
    title: blocks.map((block) => block.title),
    grid: blocks.map((block) => block.grid),
    xAxis: blocks.map((block) => block.xAxis),
    yAxis: blocks.map((block) => block.yAxis),
    series: blocks.map((block) => block.series),
  };
}

/**
 * Texto accesible con todos los valores, porque el canvas de ECharts no lo lee un lector de pantalla.
 * @param {import('../../../shared/types.js').CityResult[]} results
 */
function barsSummary(results) {
  return METRICS.map((metric) => {
    const cities = results.map((result) => {
      const value = currentValue(result, metric.key);
      return `${result.city} ${value === null ? 'sin datos' : formatMetric(value, metric)}`;
    });
    return `${metric.label}: ${cities.join(', ')}`;
  }).join('. ');
}

/**
 * Lectura actual de A y B en barras horizontales de ECharts, una métrica por bloque y cada una
 * con su propia escala, porque °C, % y m/s no comparten eje. Las barras se animan al cambiar
 * de ciudad o al llegar una lectura nueva; una ciudad en error muestra una raya.
 * @param {{ results: import('../../../shared/types.js').CityResult[] }} props
 */
export function CurrentBarsChart({ results }) {
  const { token } = theme.useToken();
  const isDesktop = Grid.useBreakpoint().md;
  const blockHeight = isDesktop ? 92 : 80;
  const option = useMemo(
    () => barsOption({ results, blockHeight, isDesktop, token }),
    [results, blockHeight, isDesktop, token],
  );
  const chartRef = useEChart(option);

  return (
    <Panel title={isDesktop ? 'Comparación entre ciudades · ahora' : 'Comparación · ahora'}>
      <div
        ref={chartRef}
        role="img"
        aria-label={barsSummary(results)}
        style={{ width: '100%', height: blockHeight * METRICS.length }}
      />
      {isDesktop && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Cada métrica usa su propia escala (temperatura 0–35 °C, humedad 0–100 %, viento 0–6 m/s).
          Un dato guardado se compara igual, marcado como tal en su tarjeta.
        </Typography.Text>
      )}
    </Panel>
  );
}

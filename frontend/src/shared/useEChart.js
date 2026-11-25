import { BarChart, EffectScatterChart, LineChart, ScatterChart } from 'echarts/charts';
import {
  DataZoomInsideComponent,
  DataZoomSliderComponent,
  GridComponent,
  MarkAreaComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';
import { init, use as registerEChartsModules } from 'echarts/core';
import { AxisBreak } from 'echarts/features';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';

// Solo los módulos que usan las gráficas del dashboard, para no cargar ECharts completo.
registerEChartsModules([
  LineChart,
  BarChart,
  ScatterChart,
  EffectScatterChart,
  GridComponent,
  TitleComponent,
  TooltipComponent,
  DataZoomInsideComponent,
  DataZoomSliderComponent,
  MarkAreaComponent,
  AxisBreak,
  CanvasRenderer,
]);

/**
 * Monta una instancia de ECharts en el `div` devuelto, la ajusta al ancho del contenedor y
 * le aplica `option` cada vez que cambia. Al reemplazar solo series y zoom se conserva el
 * zoom que eligió el usuario cuando llegan datos nuevos, y las barras se animan al cambiar.
 * @param {object} option Opción de ECharts; conviene memorizarla para no redibujar en cada render.
 * @returns {import('react').RefObject<HTMLDivElement>}
 */
export function useEChart(option) {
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

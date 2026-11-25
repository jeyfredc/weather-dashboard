import { Card, Divider, Empty } from 'antd';
import { CurrentBarsChart } from './CurrentBarsChart.jsx';
import { TrendChart } from './TrendChart.jsx';

/**
 * Bloque de gráficos de la comparación: serie temporal y barras de la lectura actual.
 * @param {{
 *   data: import('../../../shared/types.js').DashboardData,
 *   hours: number,
 *   isDesktop: boolean,
 * }} props
 */
export function ComparisonChart({ data, hours, isDesktop }) {
  const hasReadings = data.cities.some((result) => result.status === 'ok');

  return (
    <Card title="Comparación">
      {hasReadings ? (
        <>
          <TrendChart
            results={data.cities}
            generatedAt={data.generated_at}
            hours={hours}
            height={isDesktop ? 320 : 240}
          />
          <Divider />
          <CurrentBarsChart results={data.cities} />
        </>
      ) : (
        <Empty description="Ninguna de las dos ciudades tiene lecturas para graficar." />
      )}
    </Card>
  );
}

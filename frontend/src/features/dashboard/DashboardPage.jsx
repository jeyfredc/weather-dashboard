import { Button, Col, Grid, Result, Row, Space } from 'antd';
import { useComparisonStore } from '../../shared/useComparisonStore.js';
import { CityCard } from './components/CityCard.jsx';
import { CityPicker } from './components/CityPicker.jsx';
import { ComparisonChart } from './components/ComparisonChart.jsx';
import { DashboardSkeleton } from './components/DashboardSkeleton.jsx';
import { MobileComparison } from './components/MobileComparison.jsx';
import { useDashboardData } from './queries.js';

/**
 * Página del dashboard: selector de ciudades, comparación actual y gráficos del par elegido.
 * Resuelve los estados de la petición; los de cada ciudad los resuelven sus componentes.
 */
export function DashboardPage() {
  const cities = useComparisonStore((s) => s.cities);
  const hours = useComparisonStore((s) => s.hours);
  const isDesktop = Grid.useBreakpoint().md;
  const { data, isPending, isError, error, refetch, isFetching } = useDashboardData(cities, hours);
  const retrying = isFetching && !isPending;

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <CityPicker />
      {isPending ? (
        <DashboardSkeleton isDesktop={isDesktop} />
      ) : isError ? (
        <Result
          status="warning"
          title="No se pudo cargar la comparación."
          subTitle={error.message}
          extra={
            <Button onClick={() => refetch()} loading={retrying}>
              Reintentar
            </Button>
          }
        />
      ) : (
        <>
          {isDesktop ? (
            <Row gutter={[16, 16]}>
              {data.cities.map((result) => (
                <Col xs={24} md={12} key={result.slot}>
                  <CityCard result={result} onRetry={refetch} retrying={retrying} />
                </Col>
              ))}
            </Row>
          ) : (
            <MobileComparison results={data.cities} onRetry={refetch} retrying={retrying} />
          )}
          <ComparisonChart data={data} hours={hours} isDesktop={isDesktop} />
        </>
      )}
    </Space>
  );
}

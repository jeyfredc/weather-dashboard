import { Button, Col, Flex, Grid, Result, Row } from 'antd';
import { useComparisonStore } from '../../shared/useComparisonStore.js';
import { CityCard } from './components/CityCard.jsx';
import { CityNotice } from './components/CityNotice.jsx';
import { CityPicker } from './components/CityPicker.jsx';
import { ComparisonChart } from './components/ComparisonChart.jsx';
import { DashboardSkeleton } from './components/DashboardSkeleton.jsx';
import { MobileComparison } from './components/MobileComparison.jsx';
import { Panel } from './components/Panel.jsx';
import { TechFooter } from './components/TechFooter.jsx';
import { useDashboardData } from './queries.js';

/**
 * Comparación del par: avisos por ciudad, tarjetas (o filas por métrica en móvil) y gráficos.
 * @param {{
 *   data: import('../../shared/types.js').DashboardData,
 *   hours: number,
 *   isDesktop: boolean,
 *   onRetry: () => void,
 *   retrying: boolean,
 * }} props
 */
function Comparison({ data, hours, isDesktop, onRetry, retrying }) {
  return (
    <>
      {data.cities.map((result) => (
        <CityNotice key={result.slot} result={result} />
      ))}
      {isDesktop ? (
        <Row gutter={20}>
          {data.cities.map((result) => (
            <Col span={12} key={result.slot}>
              <CityCard result={result} onRetry={onRetry} retrying={retrying} />
            </Col>
          ))}
        </Row>
      ) : (
        <MobileComparison results={data.cities} onRetry={onRetry} retrying={retrying} />
      )}
      <ComparisonChart data={data} hours={hours} />
    </>
  );
}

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

  let content;
  if (isPending) {
    content = <DashboardSkeleton cities={cities} isDesktop={isDesktop} />;
  } else if (isError) {
    content = (
      <Panel label="Error de la comparación">
        <Result
          status="warning"
          title="No se pudo cargar la comparación."
          subTitle={error.message}
          extra={
            <Button type="primary" onClick={() => refetch()} loading={retrying}>
              Reintentar
            </Button>
          }
        />
      </Panel>
    );
  } else {
    content = (
      <Comparison
        data={data}
        hours={hours}
        isDesktop={isDesktop}
        onRetry={refetch}
        retrying={retrying}
      />
    );
  }

  return (
    <Flex vertical gap={isDesktop ? 20 : 16}>
      <CityPicker />
      {content}
      <TechFooter />
    </Flex>
  );
}

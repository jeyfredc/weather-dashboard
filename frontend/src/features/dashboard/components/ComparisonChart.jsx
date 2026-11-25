import { Col, Empty, Row } from 'antd';
import { CurrentBarsChart } from './CurrentBarsChart.jsx';
import { Panel } from '../../../shared/Panel.jsx';
import { TrendChart } from './TrendChart.jsx';

/**
 * Gráficos de la comparación: serie temporal y barras de la lectura actual, lado a lado en
 * pantallas anchas y apilados en las estrechas.
 * @param {{ data: import('../../../shared/types.js').DashboardData, hours: number }} props
 */
export function ComparisonChart({ data, hours }) {
  if (!data.cities.some((result) => result.status === 'ok')) {
    return (
      <Panel label="Gráficos">
        <Empty description="Ninguna de las dos ciudades tiene lecturas para graficar." />
      </Panel>
    );
  }

  return (
    <Row gutter={[20, 16]}>
      <Col xs={24} lg={12}>
        <TrendChart results={data.cities} generatedAt={data.generated_at} hours={hours} />
      </Col>
      <Col xs={24} lg={12}>
        <CurrentBarsChart results={data.cities} />
      </Col>
    </Row>
  );
}

import { Col, Row, Typography, theme } from 'antd';
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { formatNumber } from '../../../shared/format.js';
import { slotColors } from '../../../shared/slotColors.js';
import { METRICS } from '../metrics.js';

const BAR_CHART_HEIGHT = 160;

/**
 * Lectura actual de A y B en barras: un gráfico por métrica, cada uno con su propia escala,
 * porque °C, % y m/s no comparten eje. Las ciudades en error no aparecen.
 * @param {{ results: import('../../../shared/types.js').CityResult[] }} props
 */
export function CurrentBarsChart({ results }) {
  const { token } = theme.useToken();
  const colors = slotColors(token);
  const available = results.filter((result) => result.status === 'ok');

  return (
    <Row gutter={[16, 16]}>
      {METRICS.map((metric) => (
        <Col xs={24} sm={8} key={metric.key}>
          <Typography.Text type="secondary">
            {metric.label} ({metric.unit})
          </Typography.Text>
          <ResponsiveContainer width="100%" height={BAR_CHART_HEIGHT}>
            <BarChart
              data={available.map((result) => ({
                city: result.city,
                slot: result.slot,
                value: result.current[metric.key],
              }))}
              margin={{ top: 20, right: 8, bottom: 0, left: 0 }}
            >
              <XAxis dataKey="city" fontSize={12} />
              <YAxis width={36} fontSize={12} />
              <Bar dataKey="value" isAnimationActive={false} maxBarSize={48}>
                {available.map((result) => (
                  <Cell key={result.slot} fill={colors[result.slot]} />
                ))}
                <LabelList dataKey="value" position="top" formatter={formatNumber} fontSize={12} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Col>
      ))}
    </Row>
  );
}

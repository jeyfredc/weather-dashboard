import { Badge, Card, Col, Row, Space, Typography, theme } from 'antd';
import { formatTime } from '../../../shared/format.js';
import { slotColors } from '../../../shared/slotColors.js';
import { METRICS, formatMetric } from '../metrics.js';
import { CityErrorResult } from './CityErrorResult.jsx';
import { CityNotice } from './CityNotice.jsx';
import { SourceTag } from './SourceTag.jsx';

/**
 * Valor de la ciudad en una métrica, o una raya si la ciudad no tiene lectura.
 * @param {import('../../../shared/types.js').CityResult} result
 * @param {(typeof METRICS)[number]} metric
 */
function cityValue(result, metric) {
  return result.status === 'ok' ? formatMetric(result.current[metric.key], metric) : '—';
}

/**
 * Vista móvil de la comparación: una fila por métrica con las ciudades A y B en columnas,
 * y debajo los avisos o el error de cada ciudad.
 * @param {{
 *   results: import('../../../shared/types.js').CityResult[],
 *   onRetry: () => void,
 *   retrying: boolean,
 * }} props
 */
export function MobileComparison({ results, onRetry, retrying }) {
  const { token } = theme.useToken();
  const colors = slotColors(token);
  const rowStyle = { paddingBlock: 8, borderTop: `1px solid ${token.colorBorderSecondary}` };

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card size="small">
        <Row gutter={8} style={{ paddingBottom: 8 }}>
          <Col span={8} />
          {results.map((result) => (
            <Col span={8} key={result.slot}>
              <Space direction="vertical" size={4}>
                <Badge color={colors[result.slot]} text={<strong>{result.city}</strong>} />
                {result.status === 'ok' && <SourceTag source={result.source} />}
              </Space>
            </Col>
          ))}
        </Row>
        {METRICS.map((metric) => (
          <Row gutter={8} key={metric.key} style={rowStyle}>
            <Col span={8}>
              <Typography.Text type="secondary">{metric.label}</Typography.Text>
            </Col>
            {results.map((result) => (
              <Col span={8} key={result.slot}>
                <Typography.Text strong>{cityValue(result, metric)}</Typography.Text>
              </Col>
            ))}
          </Row>
        ))}
        <Row gutter={8} style={rowStyle}>
          <Col span={8}>
            <Typography.Text type="secondary">Lectura</Typography.Text>
          </Col>
          {results.map((result) => (
            <Col span={8} key={result.slot}>
              {result.status === 'ok' ? formatTime(result.observed_at) : '—'}
            </Col>
          ))}
        </Row>
      </Card>
      {results.map((result) =>
        result.status === 'error' ? (
          <Card
            size="small"
            key={result.slot}
            style={{ borderTop: `3px solid ${colors[result.slot]}` }}
          >
            <Badge color={colors[result.slot]} text={result.city} />
            <CityErrorResult result={result} onRetry={onRetry} retrying={retrying} />
          </Card>
        ) : (
          <CityNotice key={result.slot} result={result} />
        ),
      )}
    </Space>
  );
}

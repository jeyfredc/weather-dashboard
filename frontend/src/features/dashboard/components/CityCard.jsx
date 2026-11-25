import { Badge, Card, Col, Row, Space, Statistic, Typography, theme } from 'antd';
import { formatNumber, formatRelative, formatTime } from '../../../shared/format.js';
import { slotColors } from '../../../shared/slotColors.js';
import { METRICS } from '../metrics.js';
import { CityErrorResult } from './CityErrorResult.jsx';
import { CityNotice } from './CityNotice.jsx';
import { SourceTag } from './SourceTag.jsx';

/**
 * Tarjeta de una ciudad con su lectura actual, su origen y los avisos que correspondan.
 * Decide por `status`, `source` y `slot`, nunca por el nombre de la ciudad.
 * @param {{
 *   result: import('../../../shared/types.js').CityResult,
 *   onRetry: () => void,
 *   retrying: boolean,
 * }} props
 */
export function CityCard({ result, onRetry, retrying }) {
  const { token } = theme.useToken();
  const color = slotColors(token)[result.slot];

  return (
    <Card
      title={<Badge color={color} text={result.city} />}
      extra={result.status === 'ok' && <SourceTag source={result.source} />}
      style={{ borderTop: `3px solid ${color}`, height: '100%' }}
    >
      {result.status === 'error' ? (
        <CityErrorResult result={result} onRetry={onRetry} retrying={retrying} />
      ) : (
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <CityNotice result={result} />
          <Row gutter={16}>
            {METRICS.map((metric) => (
              <Col span={8} key={metric.key}>
                <Statistic
                  title={metric.label}
                  value={formatNumber(result.current[metric.key])}
                  suffix={metric.unit}
                />
              </Col>
            ))}
          </Row>
          <Typography.Text type="secondary">
            Lectura de las {formatTime(result.observed_at)} · {formatRelative(result.observed_at)}
          </Typography.Text>
        </Space>
      )}
    </Card>
  );
}

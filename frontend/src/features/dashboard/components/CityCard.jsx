import { Flex, Typography } from 'antd';
import { NewTag } from '../../../realtime/NewTag.jsx';
import { useNewReading } from '../../../realtime/useLiveStore.js';
import { formatNumber, formatTime } from '../../../shared/format.js';
import { SLOT_TINTS } from '../../../shared/slotColors.js';
import { HEADING_FONT, TONES } from '../../../shared/theme.js';
import { METRICS } from '../metrics.js';
import { CityErrorResult } from './CityErrorResult.jsx';
import { Panel } from '../../../shared/Panel.jsx';
import { SlotDot } from '../../../shared/SlotDot.jsx';
import { SourceTag } from './SourceTag.jsx';

/**
 * Tarjeta de una ciudad: nombre con el punto de su posición, hora de lectura, origen y
 * un recuadro por métrica; si acaba de llegar una lectura por WebSocket lleva "Nuevo".
 * Decide por `status`, `source` y `slot`, nunca por el nombre.
 * @param {{
 *   result: import('../../../shared/types.js').CityResult,
 *   onRetry: () => void,
 *   retrying: boolean,
 * }} props
 */
export function CityCard({ result, onRetry, retrying }) {
  const newReading = useNewReading(result.city);
  const isFallback = result.source === 'db_fallback';
  const tileBackground = isFallback ? TONES.warning.bg : SLOT_TINTS[result.slot];

  return (
    <Panel label={result.city}>
      <Flex align="center" gap={10} wrap>
        <SlotDot slot={result.slot} size={12} />
        <Typography.Title level={2} style={{ margin: 0, fontFamily: HEADING_FONT, fontSize: 22 }}>
          {result.city}
        </Typography.Title>
        {result.status === 'ok' && (
          <>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              lectura {formatTime(result.observed_at)}
            </Typography.Text>
            {newReading && <NewTag timestamp={newReading.timestamp} />}
            <span style={{ marginLeft: 'auto' }}>
              <SourceTag source={result.source} observedAt={result.observed_at} />
            </span>
          </>
        )}
      </Flex>
      {result.status === 'error' ? (
        <CityErrorResult result={result} onRetry={onRetry} retrying={retrying} />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
          {METRICS.map((metric) => (
            <Flex
              vertical
              gap={4}
              key={metric.key}
              style={{ padding: 14, borderRadius: 10, background: tileBackground }}
            >
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                {metric.label}
              </Typography.Text>
              <span
                style={{
                  fontFamily: HEADING_FONT,
                  fontSize: 34,
                  fontWeight: 600,
                  lineHeight: '40px',
                }}
              >
                {formatNumber(result.current[metric.key])}{' '}
                <span style={{ fontSize: 18 }}>{metric.unit}</span>
              </span>
            </Flex>
          ))}
        </div>
      )}
    </Panel>
  );
}

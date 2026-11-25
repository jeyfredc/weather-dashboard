import { Flex, Typography, theme } from 'antd';
import { NewTag } from '../../../realtime/NewTag.jsx';
import { useNewReading } from '../../../realtime/useLiveStore.js';
import { formatNumber } from '../../../shared/format.js';
import { HEADING_FONT, TONES } from '../../../shared/theme.js';
import { METRICS } from '../metrics.js';
import { CityErrorResult } from './CityErrorResult.jsx';
import { Panel } from '../../../shared/Panel.jsx';
import { SlotDot } from '../../../shared/SlotDot.jsx';
import { SourceTag } from './SourceTag.jsx';

const ROW_COLUMNS = '92px minmax(0, 1fr) minmax(0, 1fr)';

/**
 * Celda de origen de una ciudad en móvil: su pastilla y, si acaba de llegar, "Nuevo".
 * @param {{ result: import('../../../shared/types.js').CityResult }} props
 */
function SourceCell({ result }) {
  const newReading = useNewReading(result.city);
  return (
    <Flex vertical align="start" gap={4}>
      <SourceTag source={result.source} observedAt={result.observed_at} compact />
      {newReading && <NewTag timestamp={newReading.timestamp} />}
    </Flex>
  );
}

/**
 * Vista móvil de la comparación: una fila por métrica con las ciudades A y B en columnas,
 * el origen de cada lectura al pie y, debajo, el error de la ciudad que no se pudo cargar.
 * @param {{
 *   results: import('../../../shared/types.js').CityResult[],
 *   onRetry: () => void,
 *   retrying: boolean,
 * }} props
 */
export function MobileComparison({ results, onRetry, retrying }) {
  const { token } = theme.useToken();
  const rowStyle = {
    display: 'grid',
    gridTemplateColumns: ROW_COLUMNS,
    alignItems: 'baseline',
    gap: '0 6px',
    padding: 14,
    borderBottom: `1px solid ${token.colorFillSecondary}`,
  };
  const failed = results.filter((result) => result.status === 'error');

  return (
    <Flex vertical gap={16}>
      <section
        aria-label="Comparación actual"
        style={{
          background: token.colorBgContainer,
          border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: token.borderRadiusLG,
          overflow: 'hidden',
        }}
      >
        <div style={{ ...rowStyle, alignItems: 'center', paddingBlock: 12 }}>
          <span />
          {results.map((result) => (
            <Flex align="center" gap={6} key={result.slot} style={{ minWidth: 0, fontSize: 13 }}>
              <SlotDot slot={result.slot} size={8} />
              <Typography.Text strong ellipsis>
                {result.city}
              </Typography.Text>
            </Flex>
          ))}
        </div>
        {METRICS.map((metric) => (
          <div key={metric.key} style={rowStyle}>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {metric.label}
            </Typography.Text>
            {results.map((result) => (
              <span
                key={result.slot}
                style={{ fontFamily: HEADING_FONT, fontSize: 24, fontWeight: 600 }}
              >
                {result.status === 'ok' ? formatNumber(result.current[metric.key]) : '—'}
                {result.status === 'ok' && <span style={{ fontSize: 14 }}> {metric.unit}</span>}
              </span>
            ))}
          </div>
        ))}
        <div
          style={{
            ...rowStyle,
            alignItems: 'start',
            paddingBlock: 10,
            borderBottom: 0,
            background: token.colorBgLayout,
          }}
        >
          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            Origen
          </Typography.Text>
          {results.map((result) =>
            result.status === 'ok' ? (
              <SourceCell key={result.slot} result={result} />
            ) : (
              <span key={result.slot} style={{ fontSize: 11, color: TONES.danger.text }}>
                Sin datos
              </span>
            ),
          )}
        </div>
      </section>
      {failed.map((result) => (
        <Panel key={result.slot} label={`Error de ${result.city}`}>
          <Flex align="center" gap={8}>
            <SlotDot slot={result.slot} />
            <Typography.Text strong>{result.city}</Typography.Text>
          </Flex>
          <CityErrorResult result={result} onRetry={onRetry} retrying={retrying} />
        </Panel>
      ))}
    </Flex>
  );
}

import { Tooltip } from 'antd';
import { formatDateTime } from '../../../shared/format.js';
import { TONES } from '../../../shared/theme.js';

/**
 * Texto y tono de la pastilla según el origen; el respaldo dice de cuándo es el dato.
 * @param {import('../../../shared/types.js').WeatherSource} source
 * @param {string} observedAt
 */
function describeSource(source, observedAt) {
  switch (source) {
    case 'cache':
      return {
        label: 'Cache Redis · TTL 10 min',
        tone: 'neutral',
        hint: 'Lectura vigente en el cache Redis.',
      };
    case 'api':
      return { label: 'API OpenWeather', tone: 'neutral', hint: 'Recién traída de OpenWeather.' };
    case 'first_fetch':
      return {
        label: 'API · primera consulta',
        tone: 'info',
        hint: 'Primera lectura guardada de esta ciudad.',
      };
    default:
      return {
        label: `BD · dato de ${formatDateTime(observedAt)}`,
        tone: 'warning',
        hint: 'OpenWeather no respondió; es la última lectura en la base de datos.',
      };
  }
}

/**
 * Pastilla con el origen de la lectura de una ciudad (cache, API, primera consulta o BD).
 * @param {{
 *   source: import('../../../shared/types.js').WeatherSource,
 *   observedAt: string,
 *   compact?: boolean,
 * }} props
 */
export function SourceTag({ source, observedAt, compact = false }) {
  const { label, tone, hint } = describeSource(source, observedAt);
  const colors = TONES[tone];

  return (
    <Tooltip title={hint}>
      <span
        style={{
          display: 'inline-block',
          padding: compact ? '2px 6px' : '4px 10px',
          borderRadius: 6,
          background: colors.bg,
          color: colors.text,
          fontSize: compact ? 11 : 12,
          fontWeight: tone === 'warning' ? 700 : 600,
          whiteSpace: compact ? 'normal' : 'nowrap',
        }}
      >
        {label}
      </span>
    </Tooltip>
  );
}

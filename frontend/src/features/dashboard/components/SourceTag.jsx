import { Tag, Tooltip } from 'antd';

const SOURCE_TAGS = {
  cache: {
    label: 'En caché',
    color: undefined,
    hint: 'Lectura vigente en el cache Redis (10 min).',
  },
  api: { label: 'En vivo', color: 'green', hint: 'Recién traída de OpenWeather.' },
  first_fetch: {
    label: 'Primera consulta',
    color: 'blue',
    hint: 'Primera lectura guardada de esta ciudad.',
  },
  db_fallback: {
    label: 'Dato guardado',
    color: 'warning',
    hint: 'OpenWeather no respondió; es la última lectura en la base de datos.',
  },
};

/**
 * Etiqueta con el origen de la lectura de una ciudad.
 * @param {{ source: import('../../../shared/types.js').WeatherSource }} props
 */
export function SourceTag({ source }) {
  const tag = SOURCE_TAGS[source];
  return (
    <Tooltip title={tag.hint}>
      <Tag color={tag.color} style={{ marginInlineEnd: 0 }}>
        {tag.label}
      </Tag>
    </Tooltip>
  );
}

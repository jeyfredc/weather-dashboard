import { FallbackBanner } from './FallbackBanner.jsx';
import { FirstFetchNotice } from './FirstFetchNotice.jsx';

/**
 * Aviso que corresponde al origen de la ciudad (respaldo o primera consulta), o nada.
 * @param {{ result: import('../../../shared/types.js').CityResult }} props
 */
export function CityNotice({ result }) {
  if (result.source === 'db_fallback') {
    return <FallbackBanner city={result.city} observedAt={result.observed_at} />;
  }
  if (result.source === 'first_fetch') {
    return <FirstFetchNotice city={result.city} observedAt={result.observed_at} />;
  }
  return null;
}

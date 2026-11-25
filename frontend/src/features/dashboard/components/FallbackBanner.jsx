import { Alert } from 'antd';
import { formatDateTime } from '../../../shared/format.js';

/**
 * Aviso de que la ciudad muestra su última lectura guardada porque OpenWeather no respondió.
 * @param {{ city: string, observedAt: string }} props
 */
export function FallbackBanner({ city, observedAt }) {
  return (
    <Alert
      type="warning"
      showIcon
      message={`OpenWeather no respondió; mostramos la última lectura guardada de ${city} (${formatDateTime(observedAt)}).`}
      description="Reintentamos automáticamente cada minuto."
    />
  );
}

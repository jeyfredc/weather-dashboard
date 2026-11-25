import { Alert } from 'antd';
import { formatDateTime } from '../../../shared/format.js';

/**
 * Aviso de que una ciudad muestra su última lectura guardada porque OpenWeather no respondió.
 * @param {{ city: string, observedAt: string }} props
 */
export function FallbackBanner({ city, observedAt }) {
  return (
    <Alert
      type="warning"
      showIcon
      role="alert"
      message={
        <>
          <strong>OpenWeather no respondió para {city}.</strong> Mostramos el último dato guardado (
          {formatDateTime(observedAt)}). Reintentamos automáticamente cada minuto; la otra ciudad no
          se ve afectada.
        </>
      }
    />
  );
}

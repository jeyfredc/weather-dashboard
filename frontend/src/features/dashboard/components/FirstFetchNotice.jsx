import { Alert } from 'antd';
import { formatDateTime } from '../../../shared/format.js';

/**
 * Aviso de que una ciudad se consultó por primera vez y su histórico empieza ahora.
 * @param {{ city: string, observedAt: string }} props
 */
export function FirstFetchNotice({ city, observedAt }) {
  return (
    <Alert
      type="info"
      showIcon
      role="status"
      message={
        <>
          <strong>{city} se consultó por primera vez</strong> y quedó guardada en la base de datos.
          Su histórico empieza {formatDateTime(observedAt)}: la serie se dibujará cuando haya más
          lecturas.
        </>
      }
    />
  );
}

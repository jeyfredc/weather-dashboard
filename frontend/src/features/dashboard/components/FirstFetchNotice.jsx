import { Alert } from 'antd';
import { formatDateTime } from '../../../shared/format.js';

/**
 * Aviso de que la ciudad se consultó por primera vez y su histórico empieza ahora.
 * @param {{ city: string, observedAt: string }} props
 */
export function FirstFetchNotice({ city, observedAt }) {
  return (
    <Alert
      type="info"
      showIcon
      message={`${city} se consultó por primera vez; su histórico empieza ${formatDateTime(observedAt)}.`}
    />
  );
}

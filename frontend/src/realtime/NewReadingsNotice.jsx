import { Alert, Button } from 'antd';
import { formatTime } from '../shared/format.js';
import { useComparisonStore } from '../shared/useComparisonStore.js';
import { useLiveStore } from './useLiveStore.js';

/**
 * Aviso "2 lecturas nuevas · 10:42" sobre la tabla. Si la tabla no está en la primera página
 * ofrece "Ver", que vuelve a ella; así las filas no se mueven bajo el cursor.
 */
export function NewReadingsNotice() {
  const count = useLiveStore((s) => s.newReadingsCount);
  const lastEventAt = useLiveStore((s) => s.lastEventAt);
  const clearNewReadings = useLiveStore((s) => s.clearNewReadings);
  const page = useComparisonStore((s) => s.page);
  const setPage = useComparisonStore((s) => s.setPage);

  if (count === 0) return null;

  const showFirstPage = () => {
    setPage(1);
    clearNewReadings();
  };

  return (
    <Alert
      type="success"
      showIcon
      closable
      onClose={clearNewReadings}
      message={`${count} ${count === 1 ? 'lectura nueva' : 'lecturas nuevas'} · ${formatTime(lastEventAt)}`}
      action={
        page !== 1 && (
          <Button size="small" onClick={showFirstPage}>
            Ver
          </Button>
        )
      }
    />
  );
}

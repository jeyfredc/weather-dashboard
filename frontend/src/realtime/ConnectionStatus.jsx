import { Button, Flex, Grid } from 'antd';
import { useEffect, useState } from 'react';
import { TONES } from '../shared/theme.js';
import { useLiveStore } from './useLiveStore.js';

const STATUS_TONES = {
  connecting: 'neutral',
  open: 'success',
  reconnecting: 'warning',
  offline: 'danger',
};

/**
 * Hora actual que se renueva cada segundo mientras `active`; sirve para la cuenta atrás.
 * @param {boolean} active
 */
function useTicker(active) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

/**
 * Texto de la pastilla según el estado de la conexión.
 * @param {{ status: string, attempt: number, nextRetryAt: number | null }} live
 * @param {number} now
 */
function describeStatus({ status, attempt, nextRetryAt }, now) {
  switch (status) {
    case 'open':
      return 'En vivo';
    case 'reconnecting': {
      const seconds = Math.ceil(((nextRetryAt ?? now) - now) / 1000);
      return seconds > 0
        ? `Reconectando en ${seconds} s · intento ${attempt}`
        : `Reconectando… · intento ${attempt}`;
    }
    case 'offline':
      return 'Sin tiempo real';
    default:
      return 'Conectando…';
  }
}

/**
 * Pastilla de la cabecera con el estado del WebSocket; sin conexión ofrece "Reconectar".
 * @param {{ onReconnect: () => void }} props
 */
export function ConnectionStatus({ onReconnect }) {
  const status = useLiveStore((s) => s.status);
  const attempt = useLiveStore((s) => s.attempt);
  const nextRetryAt = useLiveStore((s) => s.nextRetryAt);
  const isDesktop = Grid.useBreakpoint().md;
  const now = useTicker(status === 'reconnecting');
  const tone = TONES[STATUS_TONES[status]];

  return (
    <Flex align="center" gap={8} style={{ marginLeft: 'auto', minWidth: 0 }}>
      <Flex
        align="center"
        gap={6}
        style={{
          padding: '4px 10px',
          borderRadius: 999,
          background: tone.bg,
          color: tone.text,
          fontSize: isDesktop ? 13 : 12,
          fontWeight: 600,
          whiteSpace: 'nowrap',
        }}
      >
        <span
          aria-hidden="true"
          style={{ width: 8, height: 8, borderRadius: '50%', background: 'currentColor' }}
        />
        {describeStatus({ status, attempt, nextRetryAt }, now)}
      </Flex>
      {status === 'offline' && (
        <Button size="small" onClick={onReconnect}>
          Reconectar
        </Button>
      )}
    </Flex>
  );
}

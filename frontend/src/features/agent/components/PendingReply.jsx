import { Flex, Skeleton, Typography } from 'antd';
import { TONES } from '../../../shared/theme.js';
import { StatusPill } from './StatusPill.jsx';

/**
 * Respuesta en curso: el backend responde de una vez (sin streaming), así que solo se muestra
 * que el run se está ejecutando y un esqueleto de la respuesta.
 */
export function PendingReply() {
  return (
    <Flex vertical gap={8} role="status" aria-live="polite">
      <div>
        <StatusPill label="Ejecutando" tone={TONES.info} />
      </div>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        ✓ Pregunta recibida · ⟳ Consultando el histórico…
      </Typography.Text>
      <Skeleton active title={false} paragraph={{ rows: 3, width: ['100%', '90%', '60%'] }} />
    </Flex>
  );
}

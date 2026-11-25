import { Button, Flex, Typography } from 'antd';
import { TONES } from '../../../shared/theme.js';
import { StatusPill } from './StatusPill.jsx';

/**
 * Error seguro del LLM en lugar de la respuesta (HU-16): mensaje genérico, referencia del run
 * y Reintentar. Si falta configurar el LLM lo dice, porque reintentar no lo arregla.
 * @param {{ error: import('../../../shared/http.js').ApiError, onRetry: () => void }} props
 */
export function LlmErrorReply({ error, onRetry }) {
  const notConfigured = error.code === 'llm_no_configurado';

  return (
    <Flex
      vertical
      gap={8}
      role="alert"
      style={{
        padding: 12,
        borderRadius: 8,
        background: TONES.danger.bg,
        border: `1px solid ${TONES.danger.border}`,
      }}
    >
      <div>
        <StatusPill label="Error" tone={TONES.danger} />
      </div>
      {notConfigured ? (
        <Typography.Text>
          El agente no está configurado: falta <Typography.Text code>LLM_MODEL</Typography.Text> o{' '}
          <Typography.Text code>LLM_API_KEY</Typography.Text> en el <code>.env</code> del backend.
          Tu pregunta quedó guardada y el dashboard sigue funcionando.
        </Typography.Text>
      ) : (
        <Typography.Text>{error.message}</Typography.Text>
      )}
      <Flex align="center" gap={12} wrap>
        {!notConfigured && (
          <Button type="primary" size="small" onClick={onRetry}>
            Reintentar
          </Button>
        )}
        {error.reference && (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            ref. <Typography.Text copyable>{error.reference}</Typography.Text>
          </Typography.Text>
        )}
      </Flex>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        Detalles técnicos solo en los logs del servidor.
      </Typography.Text>
    </Flex>
  );
}

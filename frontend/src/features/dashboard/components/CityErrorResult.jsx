import { Button, Flex, Typography } from 'antd';
import { TONES } from '../../../shared/theme.js';

/**
 * Error seguro de una ciudad que no se pudo resolver: mensaje, código de referencia y Reintentar.
 * @param {{
 *   result: import('../../../shared/types.js').CityResult,
 *   onRetry: () => void,
 *   retrying: boolean,
 * }} props
 */
export function CityErrorResult({ result, onRetry, retrying }) {
  return (
    <Flex vertical align="center" gap={12} role="alert" style={{ textAlign: 'center', padding: 8 }}>
      <Flex
        align="center"
        justify="center"
        style={{ width: 56, height: 56, borderRadius: '50%', background: TONES.danger.bg }}
      >
        <svg
          aria-hidden="true"
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke={TONES.danger.text}
          strokeWidth="2"
          strokeLinecap="round"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v6M12 16.5v.5" />
        </svg>
      </Flex>
      <Typography.Text strong style={{ fontSize: 16 }}>
        No pudimos cargar el clima
      </Typography.Text>
      <Typography.Text style={{ fontSize: 14 }}>{result.error.detail}</Typography.Text>
      <Button type="primary" size="large" onClick={onRetry} loading={retrying}>
        Reintentar
      </Button>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        Código de referencia: <Typography.Text copyable>{result.error.reference}</Typography.Text>
      </Typography.Text>
    </Flex>
  );
}

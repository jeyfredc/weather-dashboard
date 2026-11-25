import { Button, Result, Typography } from 'antd';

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
    <Result
      status="warning"
      title="No pudimos cargar el clima y no hay datos guardados de esta ciudad."
      subTitle={
        <>
          <div>{result.error.detail}</div>
          <Typography.Text type="secondary">
            Código de referencia:{' '}
            <Typography.Text copyable code>
              {result.error.reference}
            </Typography.Text>
          </Typography.Text>
        </>
      }
      extra={
        <Button onClick={onRetry} loading={retrying}>
          Reintentar
        </Button>
      }
      style={{ padding: '16px 0' }}
    />
  );
}

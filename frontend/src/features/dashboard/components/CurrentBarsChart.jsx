import { Flex, Grid, Typography, theme } from 'antd';
import { formatNumber } from '../../../shared/format.js';
import { slotColors } from '../../../shared/slotColors.js';
import { METRICS } from '../metrics.js';
import { Panel } from '../../../shared/Panel.jsx';

/**
 * Lectura actual de A y B en barras horizontales, una métrica por bloque y cada una con su
 * propia escala, porque °C, % y m/s no comparten eje. Una ciudad en error muestra una raya.
 * Son `div` y no Recharts: con dos valores por métrica no hace falta un motor de gráficos.
 * @param {{ results: import('../../../shared/types.js').CityResult[] }} props
 */
export function CurrentBarsChart({ results }) {
  const { token } = theme.useToken();
  const isDesktop = Grid.useBreakpoint().md;
  const colors = slotColors(token);

  return (
    <Panel title={isDesktop ? 'Comparación entre ciudades · ahora' : 'Comparación · ahora'}>
      <Flex vertical gap={isDesktop ? 18 : 14}>
        {METRICS.map((metric) => {
          const values = results
            .filter((result) => result.status === 'ok')
            .map((result) => result.current[metric.key]);
          const scaleMax = Math.max(metric.scaleMax, ...values);

          return (
            <Flex vertical gap={6} key={metric.key}>
              <Typography.Text strong style={{ fontSize: isDesktop ? 13 : 12 }}>
                {metric.label} ({metric.unit})
              </Typography.Text>
              {results.map((result) => {
                const value = result.status === 'ok' ? result.current[metric.key] : null;
                return (
                  <Flex align="center" gap={isDesktop ? 10 : 8} key={result.slot}>
                    {isDesktop && (
                      <Typography.Text ellipsis style={{ width: 88, flex: 'none', fontSize: 13 }}>
                        {result.city}
                      </Typography.Text>
                    )}
                    <div
                      role="img"
                      aria-label={`${result.city}: ${value === null ? 'sin datos' : `${formatNumber(value)} ${metric.unit}`}`}
                      style={{
                        flex: 1,
                        height: isDesktop ? 16 : 14,
                        borderRadius: 4,
                        background: token.colorFillSecondary,
                      }}
                    >
                      <div
                        style={{
                          width: `${value === null ? 0 : (Math.max(value, 0) / scaleMax) * 100}%`,
                          height: '100%',
                          borderRadius: 4,
                          background: colors[result.slot],
                        }}
                      />
                    </div>
                    <Typography.Text
                      strong
                      style={{ width: 44, flex: 'none', textAlign: 'right', fontSize: 13 }}
                    >
                      {value === null ? '—' : formatNumber(value)}
                    </Typography.Text>
                  </Flex>
                );
              })}
            </Flex>
          );
        })}
      </Flex>
      {isDesktop && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Cada métrica usa su propia escala (temperatura 0–35 °C, humedad 0–100 %, viento 0–6 m/s).
          Un dato guardado se compara igual, marcado como tal en su tarjeta.
        </Typography.Text>
      )}
    </Panel>
  );
}

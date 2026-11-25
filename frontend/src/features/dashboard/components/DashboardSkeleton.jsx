import { Col, Flex, Row, Skeleton, Typography } from 'antd';
import { Panel } from '../../../shared/Panel.jsx';

/**
 * Bloque gris de carga con la forma del contenido que va a llegar.
 * @param {{ height: number, width?: string | number }} props
 */
function Block({ height, width = '100%' }) {
  return (
    <Skeleton.Node active style={{ width, height }}>
      <span />
    </Skeleton.Node>
  );
}

/**
 * Esqueleto con la forma de las tarjetas y los gráficos mientras llega un par nuevo; dice
 * qué ciudad se está consultando y el camino que sigue el backend.
 * @param {{ cities: [string, string], isDesktop: boolean }} props
 */
export function DashboardSkeleton({ cities, isDesktop }) {
  return (
    <Flex vertical gap={isDesktop ? 20 : 16} aria-busy="true">
      {isDesktop ? (
        <Row gutter={20}>
          {cities.map((city) => (
            <Col span={12} key={city}>
              <Panel label={`Cargando ${city}`}>
                <Block height={24} width="45%" />
                <Flex gap={12}>
                  {['temperature', 'humidity', 'wind_speed'].map((metric) => (
                    // Flex vertical estira el esqueleto; en una fila su envoltorio colapsa a ancho 0.
                    <Flex vertical flex={1} key={metric}>
                      <Block height={72} />
                    </Flex>
                  ))}
                </Flex>
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  Consultando {city}: cache Redis → API → BD…
                </Typography.Text>
              </Panel>
            </Col>
          ))}
        </Row>
      ) : (
        <Panel label="Cargando la comparación">
          <Block height={28} />
          <Block height={28} />
          <Block height={28} />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Consultando cache Redis → API → BD…
          </Typography.Text>
        </Panel>
      )}
      <Row gutter={[20, 16]}>
        <Col xs={24} lg={12}>
          <Panel label="Cargando la serie">
            <Block height={16} width="45%" />
            <Block height={isDesktop ? 220 : 170} />
          </Panel>
        </Col>
        <Col xs={24} lg={12}>
          <Panel label="Cargando la comparación actual">
            <Block height={16} width="45%" />
            <Block height={isDesktop ? 220 : 170} />
          </Panel>
        </Col>
      </Row>
    </Flex>
  );
}

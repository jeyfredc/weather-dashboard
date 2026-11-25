import { Card, Col, Row, Skeleton } from 'antd';

/**
 * Esqueleto con la forma de las tarjetas y el gráfico mientras llega un par nuevo.
 * @param {{ isDesktop: boolean }} props
 */
export function DashboardSkeleton({ isDesktop }) {
  const cardCount = isDesktop ? 2 : 1;

  return (
    <Row gutter={[16, 16]}>
      {Array.from({ length: cardCount }, (_, index) => (
        <Col xs={24} md={12} key={index}>
          <Card>
            <Skeleton active title paragraph={{ rows: 3 }} />
          </Card>
        </Col>
      ))}
      <Col span={24}>
        <Card>
          <Skeleton.Node active style={{ width: '100%', height: isDesktop ? 320 : 240 }}>
            <span />
          </Skeleton.Node>
        </Card>
      </Col>
    </Row>
  );
}

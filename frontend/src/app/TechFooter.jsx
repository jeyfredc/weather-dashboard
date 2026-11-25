import { Flex, Typography } from 'antd';

const FACTS = [
  'Fuente: OpenWeather',
  'Cache: Redis, TTL 10 min por ciudad',
  'Histórico: PostgreSQL · 10 por página',
  'Tiempo real: Django Channels · /ws/weather/',
  'Refresco automático cada 10 min (Celery, opcional)',
];

/** Pie técnico bajo el histórico: de dónde salen los datos y cómo se refrescan. */
export function TechFooter() {
  return (
    <Flex component="footer" wrap gap="8px 20px" style={{ paddingBottom: 8 }}>
      {FACTS.map((fact) => (
        <Typography.Text type="secondary" key={fact} style={{ fontSize: 12 }}>
          {fact}
        </Typography.Text>
      ))}
    </Flex>
  );
}

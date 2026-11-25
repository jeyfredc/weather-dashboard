import { Button, Flex, Typography } from 'antd';
import { useComparisonStore } from '../../../shared/useComparisonStore.js';
import { HEADING_FONT } from '../../../shared/theme.js';

/**
 * Conversación sin mensajes: qué puede responder el agente y dos preguntas de ejemplo con las
 * ciudades que el usuario está comparando, que son las que más seguro tienen histórico.
 * @param {{ onAsk: (text: string) => void, disabled: boolean }} props
 */
export function EmptyConversation({ onAsk, disabled }) {
  const [cityA, cityB] = useComparisonStore((s) => s.cities);
  const examples = [
    `¿Cuál fue la temperatura promedio en ${cityA} en los últimos 7 días?`,
    `¿Cuál fue la humedad máxima en ${cityB} hoy?`,
  ];

  return (
    <Flex vertical gap={12} style={{ paddingBlock: 8 }}>
      <Typography.Title level={3} style={{ margin: 0, fontFamily: HEADING_FONT, fontSize: 16 }}>
        Pregunta sobre el clima guardado
      </Typography.Title>
      <Typography.Text type="secondary">
        Respondo con las lecturas que el dashboard ya guardó en la base de datos: temperatura,
        humedad y viento de cada ciudad consultada, desde su primera consulta. No consulto
        OpenWeather ni el clima de ahora mismo.
      </Typography.Text>
      <Flex vertical gap={8}>
        {examples.map((question) => (
          <Button
            key={question}
            disabled={disabled}
            onClick={() => onAsk(question)}
            style={{ height: 'auto', whiteSpace: 'normal', textAlign: 'left', paddingBlock: 8 }}
          >
            {question}
          </Button>
        ))}
      </Flex>
    </Flex>
  );
}

import { Button, Flex, Typography, theme } from 'antd';
import { describeRun } from '../runStatus.js';
import { EvidenceChips } from './EvidenceChips.jsx';
import { RunStrip } from './RunStrip.jsx';
import { StatusPill } from './StatusPill.jsx';

/**
 * Texto de la respuesta con las cifras en negrita: el modelo las marca con `**…**`.
 * @param {{ text: string }} props
 */
function AnswerText({ text }) {
  return (
    <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
      {text
        .split(/\*\*(.+?)\*\*/g)
        .map((part, index) => (index % 2 === 1 ? <strong key={index}>{part}</strong> : part))}
    </Typography.Paragraph>
  );
}

/**
 * Un mensaje del chat. La pregunta va a la derecha en oscuro; la respuesta va a lo ancho con
 * su estado si no es éxito, la evidencia, las opciones rápidas de aclaración y la franja del run.
 * @param {{
 *   message: import('../../../shared/types.js').AgentMessage,
 *   onSuggestion: (text: string) => void,
 *   disabled: boolean,
 * }} props
 */
export function AgentMessage({ message, onSuggestion, disabled }) {
  const { token } = theme.useToken();

  if (message.role === 'user') {
    return (
      <Flex justify="flex-end">
        <Typography.Text
          style={{
            maxWidth: '85%',
            padding: '8px 12px',
            borderRadius: token.borderRadiusLG,
            borderBottomRightRadius: 4,
            background: token.colorText,
            color: token.colorBgContainer,
            whiteSpace: 'pre-wrap',
          }}
        >
          {message.content}
        </Typography.Text>
      </Flex>
    );
  }

  const { run } = message;
  return (
    <Flex vertical gap={8}>
      {run && run.status !== 'succeeded' && (
        <div>
          <StatusPill {...describeRun(run)} />
        </div>
      )}
      <AnswerText text={message.content} />
      {run && <EvidenceChips evidence={run.evidence} />}
      {run?.status === 'needs_clarification' && run.suggestions.length > 0 && (
        <Flex wrap gap={6}>
          {run.suggestions.map((city) => (
            <Button key={city} size="small" disabled={disabled} onClick={() => onSuggestion(city)}>
              {city}
            </Button>
          ))}
        </Flex>
      )}
      {run && <RunStrip run={run} />}
    </Flex>
  );
}

import { CloseOutlined } from '@ant-design/icons';
import { App, Button, Drawer, Flex, Grid, Tag, Typography } from 'antd';
import { HEADING_FONT, TONES } from '../../shared/theme.js';
import { ChatInput } from './components/ChatInput.jsx';
import { ConversationSelect } from './components/ConversationSelect.jsx';
import { MessageList } from './components/MessageList.jsx';
import {
  isLlmError,
  useConversations,
  useCreateConversation,
  useMessages,
  useSendMessage,
} from './queries.js';
import { useAgentStore } from './useAgentStore.js';

/**
 * Conversación que se muestra: la elegida si sigue existiendo o, si no, la más reciente.
 * @param {import('../../shared/types.js').Conversation[] | undefined} conversations
 * @param {number | null} chosenId
 * @returns {number | null}
 */
function visibleConversationId(conversations, chosenId) {
  if (conversations?.some((conversation) => conversation.id === chosenId)) return chosenId;
  return conversations?.[0]?.id ?? null;
}

/**
 * Cabecera del panel: nombre, aviso de que solo usa el histórico guardado y cerrar.
 * @param {{ onClose: () => void }} props
 */
function AgentHeader({ onClose }) {
  return (
    <Flex align="center" gap={8}>
      <Typography.Title level={2} style={{ margin: 0, fontFamily: HEADING_FONT, fontSize: 16 }}>
        Agente del clima
      </Typography.Title>
      <Tag
        bordered={false}
        style={{ margin: 0, background: TONES.neutral.bg, color: TONES.neutral.text }}
      >
        solo histórico guardado
      </Tag>
      <Button
        type="text"
        icon={<CloseOutlined />}
        onClick={onClose}
        aria-label="Cerrar el chat"
        style={{ width: 40, height: 40, marginLeft: 'auto' }}
      />
    </Flex>
  );
}

/**
 * Chat con el agente sobre el histórico guardado (HU-10 a HU-16). Un único componente para
 * ambos tamaños: panel de 400 px que deja usable el dashboard en desktop, pantalla completa en
 * móvil. Si aún no hay conversación, la crea al enviar la primera pregunta.
 */
export function AgentPanel() {
  const isOpen = useAgentStore((s) => s.isOpen);
  const close = useAgentStore((s) => s.close);
  const chosenId = useAgentStore((s) => s.conversationId);
  const selectConversation = useAgentStore((s) => s.selectConversation);
  const isDesktop = Grid.useBreakpoint().md;
  const { message } = App.useApp();

  const conversations = useConversations(isOpen);
  const conversationId = visibleConversationId(conversations.data, chosenId);
  const messages = useMessages(conversationId);
  const createConversation = useCreateConversation();
  const sendMessage = useSendMessage();

  const busy = sendMessage.isPending || createConversation.isPending;
  const llmError =
    sendMessage.isError &&
    isLlmError(sendMessage.error) &&
    sendMessage.variables.conversationId === conversationId
      ? sendMessage.error
      : null;

  /**
   * Envía una pregunta a la conversación visible, creándola primero si no hay ninguna.
   * @param {string} content
   */
  async function ask(content) {
    let targetId = conversationId;
    if (targetId === null) {
      try {
        targetId = (await createConversation.mutateAsync()).id;
      } catch (error) {
        message.error(error.message);
        return;
      }
    }
    sendMessage.mutate(
      { conversationId: targetId, content },
      {
        onError: (error) => {
          // El error del LLM se muestra dentro del chat, con su referencia y Reintentar.
          if (!isLlmError(error)) message.error(error.message);
        },
      },
    );
  }

  return (
    <Drawer
      open={isOpen}
      onClose={close}
      placement="right"
      width={isDesktop ? 400 : '100%'}
      mask={false}
      closable={false}
      title={<AgentHeader onClose={close} />}
      footer={<ChatInput onSend={ask} busy={busy} />}
      styles={{
        header: { padding: '8px 8px 8px 16px' },
        body: { padding: 0, display: 'flex', flexDirection: 'column' },
        footer: { padding: '12px 16px' },
      }}
    >
      <div style={{ padding: '10px 16px', borderBottom: `1px solid ${TONES.neutral.border}` }}>
        {conversations.isError ? (
          <Flex align="center" gap={8} role="alert">
            <Typography.Text type="danger" style={{ fontSize: 13 }}>
              No se pudo cargar el historial de conversaciones.
            </Typography.Text>
            <Button size="small" onClick={() => conversations.refetch()}>
              Reintentar
            </Button>
          </Flex>
        ) : (
          <ConversationSelect
            conversations={conversations.data}
            value={conversationId}
            onChange={selectConversation}
            onCreate={() => createConversation.mutate()}
            loading={conversations.isPending}
            creating={createConversation.isPending}
            canCreate={!busy && (messages.data?.length ?? 0) > 0}
          />
        )}
      </div>
      <MessageList
        query={messages}
        isDraft={conversationId === null}
        busy={busy}
        llmError={llmError}
        onAsk={ask}
        onRetry={() => sendMessage.mutate(sendMessage.variables)}
      />
    </Drawer>
  );
}

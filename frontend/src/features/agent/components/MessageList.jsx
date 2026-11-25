import { Button, Flex, Result, Skeleton } from 'antd';
import { useEffect, useRef } from 'react';
import { AgentMessage } from './AgentMessage.jsx';
import { EmptyConversation } from './EmptyConversation.jsx';
import { LlmErrorReply } from './LlmErrorReply.jsx';
import { PendingReply } from './PendingReply.jsx';

/** Burbujas grises mientras se recupera el historial de la conversación. */
function MessagesSkeleton() {
  return (
    <Flex vertical gap={16} aria-label="Cargando la conversación">
      <Skeleton.Input active size="small" style={{ width: 180, float: 'right' }} />
      <Skeleton active title={false} paragraph={{ rows: 3 }} />
      <Skeleton.Input active size="small" style={{ width: 140, float: 'right' }} />
      <Skeleton active title={false} paragraph={{ rows: 2 }} />
    </Flex>
  );
}

/**
 * Mensajes de la conversación con scroll propio, que baja al final cuando llega algo nuevo.
 * Resuelve carga, error y conversación vacía; debajo del último mensaje muestra la respuesta
 * en curso o el error del LLM.
 * @param {{
 *   query: import('@tanstack/react-query').UseQueryResult<import('../../../shared/types.js').AgentMessage[]>,
 *   isDraft: boolean,
 *   busy: boolean,
 *   llmError: import('../../../shared/http.js').ApiError | null,
 *   onAsk: (text: string) => void,
 *   onRetry: () => void,
 * }} props
 */
export function MessageList({ query, isDraft, busy, llmError, onAsk, onRetry }) {
  const scrollRef = useRef(null);
  const messages = query.data ?? [];

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, busy, llmError]);

  let content;
  if (!isDraft && query.isPending) {
    content = <MessagesSkeleton />;
  } else if (query.isError) {
    content = (
      <Result
        status="warning"
        title="No se pudo cargar la conversación"
        subTitle={query.error.message}
        extra={
          <Button type="primary" onClick={() => query.refetch()} loading={query.isFetching}>
            Reintentar
          </Button>
        }
      />
    );
  } else if (messages.length === 0 && !busy) {
    content = <EmptyConversation onAsk={onAsk} disabled={busy} />;
  } else {
    content = (
      <>
        {messages.map((message) => (
          <AgentMessage key={message.id} message={message} onSuggestion={onAsk} disabled={busy} />
        ))}
        {busy && <PendingReply />}
        {llmError && <LlmErrorReply error={llmError} onRetry={onRetry} />}
      </>
    );
  }

  return (
    <div
      ref={scrollRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        padding: 16,
      }}
    >
      {content}
    </div>
  );
}

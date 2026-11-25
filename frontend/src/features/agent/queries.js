import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createConversation, fetchConversations, fetchMessages, sendMessage } from './api.js';
import { useAgentStore } from './useAgentStore.js';

/** Query keys del chat. */
export const agentKeys = {
  conversations: ['agent', 'conversations'],
  messages: (conversationId) => ['agent', 'conversations', conversationId, 'messages'],
};

/**
 * Indica si el error viene del LLM (503, 504, 429, 502 con `llm_*`): en ese caso el backend
 * ya guardó la pregunta y devuelve la referencia del run.
 * @param {unknown} error
 */
export function isLlmError(error) {
  return Boolean(error?.code?.startsWith('llm_'));
}

/**
 * Conversaciones para el selector; solo se piden con el panel abierto.
 * @param {boolean} enabled
 */
export function useConversations(enabled) {
  return useQuery({
    queryKey: agentKeys.conversations,
    queryFn: fetchConversations,
    enabled,
  });
}

/**
 * Mensajes de la conversación elegida, cada respuesta con su run.
 * @param {number | null} conversationId
 */
export function useMessages(conversationId) {
  return useQuery({
    queryKey: agentKeys.messages(conversationId),
    queryFn: () => fetchMessages(conversationId),
    enabled: conversationId !== null,
  });
}

/** Crea una conversación, la pone arriba del selector y la deja elegida. */
export function useCreateConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createConversation,
    onSuccess: (conversation) => {
      queryClient.setQueryData(agentKeys.conversations, (list = []) => [conversation, ...list]);
      queryClient.setQueryData(agentKeys.messages(conversation.id), []);
      useAgentStore.getState().selectConversation(conversation.id);
    },
  });
}

/**
 * Envía una pregunta (`{ conversationId, content }`). La pregunta se ve al instante; si falla
 * por validación o red se quita, y si falla el LLM se queda porque el backend ya la guardó.
 */
export function useSendMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId, content }) => sendMessage(conversationId, content),
    onMutate: async ({ conversationId, content }) => {
      const key = agentKeys.messages(conversationId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData(key);
      const pendingQuestion = {
        id: `tmp-${Date.now()}`,
        role: 'user',
        content,
        created_at: new Date().toISOString(),
        run: null,
      };
      queryClient.setQueryData(key, (messages = []) => [...messages, pendingQuestion]);
      return { previous };
    },
    onError: (error, { conversationId }, context) => {
      if (!isLlmError(error)) {
        queryClient.setQueryData(agentKeys.messages(conversationId), context.previous);
      }
    },
    // Devolver la promesa mantiene la mutación pendiente hasta tener los mensajes nuevos: así no
    // hay un instante con la pregunta sola, sin respuesta ni "Ejecutando".
    onSettled: (_data, _error, { conversationId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: agentKeys.messages(conversationId) }),
        // La primera pregunta pasa a ser el título de la conversación.
        queryClient.invalidateQueries({ queryKey: agentKeys.conversations }),
      ]),
  });
}

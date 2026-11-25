import { apiGet, apiPost } from '../../shared/http.js';

/**
 * Conversaciones guardadas, la más reciente primero.
 * @returns {Promise<import('../../shared/types.js').Conversation[]>}
 */
export function fetchConversations() {
  return apiGet('/agent/conversations/');
}

/**
 * Crea una conversación vacía; toma como título la primera pregunta.
 * @returns {Promise<import('../../shared/types.js').Conversation>}
 */
export function createConversation() {
  return apiPost('/agent/conversations/', {});
}

/**
 * Mensajes de una conversación; las respuestas traen su run resumido.
 * @param {number} conversationId
 * @returns {Promise<import('../../shared/types.js').AgentMessage[]>}
 */
export function fetchMessages(conversationId) {
  return apiGet(`/agent/conversations/${conversationId}/messages/`);
}

/**
 * Envía una pregunta y espera la respuesta completa del agente (no hay streaming). Manda la
 * zona horaria del navegador para que "hoy" o "a las 7" se entiendan en hora local.
 * @param {number} conversationId
 * @param {string} content
 * @returns {Promise<{ message: import('../../shared/types.js').AgentMessage, run: import('../../shared/types.js').AgentRun }>}
 */
export function sendMessage(conversationId, content) {
  return apiPost(`/agent/conversations/${conversationId}/messages/`, {
    content,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}

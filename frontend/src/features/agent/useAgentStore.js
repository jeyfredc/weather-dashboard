import { create } from 'zustand';

/**
 * Estado del chat que solo existe en el navegador: si el panel está abierto y qué conversación
 * se eligió. `conversationId` en `null` significa "la más reciente".
 */
export const useAgentStore = create((set) => ({
  isOpen: false,
  conversationId: null,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
  selectConversation: (conversationId) => set({ conversationId }),
}));

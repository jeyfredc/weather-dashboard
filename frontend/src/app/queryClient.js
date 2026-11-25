import { QueryClient } from '@tanstack/react-query';

/**
 * Cliente de React Query de la app.
 * `staleTime` corto porque el backend ya cachea; solo se reintentan errores 5xx,
 * los 4xx son de validación y no se arreglan solos.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, error) => error.status >= 500 && count < 2,
    },
    mutations: { retry: false },
  },
});

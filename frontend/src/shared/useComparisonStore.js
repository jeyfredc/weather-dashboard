import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { normalizeCity } from './cities.js';

/** Filtro de ciudad y página de la tabla; vuelven a su valor inicial al cambiar el par. */
const initialTableState = { cityFilter: 'both', page: 1 };

/**
 * Par de ciudades a comparar (A y B), ventana de la serie y filtros de la tabla del histórico.
 * Lo leen el dashboard y el histórico. Solo se persisten las ciudades, para recuperarlas al recargar.
 *
 * `cityFilter` es `both`, `A` o `B`; `dateRange` es `[desde, hasta]` en `YYYY-MM-DD` o `null`.
 */
export const useComparisonStore = create(
  persist(
    (set) => ({
      cities: ['Bogota', 'Medellin'],
      hours: 24,
      dateRange: null,
      pageSize: 10,
      ...initialTableState,
      setCity: (slot, city) =>
        set((s) => ({
          cities: s.cities.with(slot === 'A' ? 0 : 1, normalizeCity(city)),
          ...initialTableState,
        })),
      swapCities: () => set((s) => ({ cities: [s.cities[1], s.cities[0]], ...initialTableState })),
      setCityFilter: (cityFilter) => set({ cityFilter, page: 1 }),
      setDateRange: (dateRange) => set({ dateRange, page: 1 }),
      setPage: (page) => set({ page }),
    }),
    { name: 'weather-comparison', partialize: (s) => ({ cities: s.cities }) },
  ),
);

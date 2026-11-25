import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { normalizeCity } from './cities.js';

/**
 * Par de ciudades a comparar (A y B) y ventana de la serie. Lo leen el dashboard y, luego, el histórico.
 * Solo se persisten las ciudades, para recuperarlas al recargar.
 */
export const useComparisonStore = create(
  persist(
    (set) => ({
      cities: ['Bogota', 'Medellin'],
      hours: 24,
      setCity: (slot, city) =>
        set((s) => ({ cities: s.cities.with(slot === 'A' ? 0 : 1, normalizeCity(city)) })),
      swapCities: () => set((s) => ({ cities: [s.cities[1], s.cities[0]] })),
    }),
    { name: 'weather-comparison', partialize: (s) => ({ cities: s.cities }) },
  ),
);

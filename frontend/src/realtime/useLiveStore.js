import { create } from 'zustand';
import { sameCity } from '../shared/cities.js';

const NEW_TAG_MS = 10_000;

/**
 * Estado del tiempo real: conexión del WebSocket y lecturas recién llegadas del par actual.
 *
 * `status` es `connecting`, `open`, `reconnecting` u `offline`. `newReadings` son las lecturas
 * que aún llevan la etiqueta "Nuevo" (duran 10 s); `newReadingsCount` y `lastEventAt` alimentan
 * el aviso "N lecturas nuevas", que dura hasta que el usuario lo cierra.
 */
export const useLiveStore = create((set) => ({
  status: 'connecting',
  attempt: 0,
  nextRetryAt: null,
  newReadings: [],
  newReadingsCount: 0,
  lastEventAt: null,
  setStatus: (status) => set({ status, attempt: 0, nextRetryAt: null }),
  scheduleRetry: (attempt, nextRetryAt) => set({ status: 'reconnecting', attempt, nextRetryAt }),
  /** @param {import('../shared/types.js').WeatherRow} reading */
  markNewData: (reading) => {
    const { id, city, timestamp } = reading;
    set((s) => ({
      newReadings: [...s.newReadings, { id, city, timestamp }],
      newReadingsCount: s.newReadingsCount + 1,
      lastEventAt: timestamp,
    }));
    setTimeout(
      () => set((s) => ({ newReadings: s.newReadings.filter((item) => item.id !== id) })),
      NEW_TAG_MS,
    );
  },
  clearNewReadings: () => set({ newReadingsCount: 0, lastEventAt: null }),
}));

/**
 * Lectura más reciente de la ciudad que aún lleva la etiqueta "Nuevo", o undefined.
 * @param {string} city
 */
export function useNewReading(city) {
  return useLiveStore((s) => s.newReadings.findLast((reading) => sameCity(reading.city, city)));
}

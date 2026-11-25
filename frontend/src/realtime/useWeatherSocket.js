import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { dashboardKeys } from '../features/dashboard/queries.js';
import { historyKeys } from '../features/history/queries.js';
import { sameCity } from '../shared/cities.js';
import { WS_URL } from '../shared/config.js';
import { useComparisonStore } from '../shared/useComparisonStore.js';
import { useLiveStore } from './useLiveStore.js';

const MAX_ATTEMPTS = 5;
const MAX_DELAY_MS = 30_000;

/**
 * Espera antes del reintento `attempt`: exponencial con tope y un poco de azar para que
 * varias pestañas no reconecten a la vez.
 * @param {number} attempt
 */
function retryDelay(attempt) {
  return Math.min(MAX_DELAY_MS, 1000 * 2 ** attempt) + Math.random() * 500;
}

/**
 * Lee un mensaje del socket; devuelve la lectura si es `weather.created`, o null si no se entiende.
 * @param {string} raw
 * @returns {import('../shared/types.js').WeatherRow | null}
 */
function parseWeatherCreated(raw) {
  try {
    const message = JSON.parse(raw);
    return message.type === 'weather.created' ? message.data : null;
  } catch {
    return null;
  }
}

/**
 * Conecta con `/ws/weather/` mientras la app está montada y, por cada lectura nueva de la
 * ciudad A o B, refresca dashboard e histórico y la marca como "Nuevo".
 * Reconecta con espera creciente; tras 5 fallos queda "Sin tiempo real" hasta que el usuario
 * pulse Reconectar o vuelva la red.
 * @returns {{ reconnect: () => void }}
 */
export function useWeatherSocket() {
  const queryClient = useQueryClient();
  const connectRef = useRef(() => {});

  useEffect(() => {
    const live = useLiveStore.getState();
    let socket = null;
    let retryTimer = null;
    let attempt = 0;

    function handleWeatherCreated(reading) {
      const { cities } = useComparisonStore.getState();
      if (!cities.some((city) => sameCity(city, reading.city))) return;
      // Se invalida en vez de editar la caché: el backend ya resuelve origen, serie y resumen.
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      queryClient.invalidateQueries({ queryKey: historyKeys.all, refetchType: 'active' });
      live.markNewData(reading);
    }

    // Quitar los handlers antes de cerrar evita que el cierre propio dispare un reintento.
    function disconnect() {
      clearTimeout(retryTimer);
      if (!socket) return;
      socket.onopen = socket.onmessage = socket.onclose = null;
      socket.close();
      socket = null;
    }

    function scheduleRetry() {
      socket = null;
      if (attempt >= MAX_ATTEMPTS) {
        live.setStatus('offline');
        return;
      }
      attempt += 1;
      const delay = retryDelay(attempt);
      live.scheduleRetry(attempt, Date.now() + delay);
      retryTimer = setTimeout(connect, delay);
    }

    function connect() {
      disconnect();
      // En un reintento el store ya está en `reconnecting` con su intento; no se pisa.
      if (attempt === 0) live.setStatus('connecting');
      socket = new WebSocket(WS_URL);
      socket.onopen = () => {
        attempt = 0;
        live.setStatus('open');
      };
      socket.onmessage = (event) => {
        const reading = parseWeatherCreated(event.data);
        if (reading) handleWeatherCreated(reading);
      };
      socket.onclose = scheduleRetry;
    }

    function reconnectNow() {
      attempt = 0;
      connect();
    }

    function goOffline() {
      disconnect();
      live.setStatus('offline');
    }

    connectRef.current = reconnectNow;
    window.addEventListener('online', reconnectNow);
    window.addEventListener('offline', goOffline);
    connect();

    return () => {
      window.removeEventListener('online', reconnectNow);
      window.removeEventListener('offline', goOffline);
      disconnect();
    };
  }, [queryClient]);

  const reconnect = useCallback(() => connectRef.current(), []);
  return { reconnect };
}

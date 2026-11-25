# Estado, caché y WebSocket

Referencia de la skill `frontend-react`. Concreta la frontera Zustand ↔ React Query.

## Cliente HTTP (`shared/http.js`)

- Base: `API_URL` de `shared/config.js` (`import.meta.env.VITE_API_URL`). Ninguna otra parte lee `import.meta.env`.
- `apiGet(path, params)` arma la query con `URLSearchParams` (omite `undefined`/`""`; los arrays se unen con coma: `cities=Cali,Medellin`), hace `fetch` y devuelve JSON.
- Respuesta no OK → `throw new ApiError(status, body.code, body.detail)`. `ApiError.message` es el `detail` del backend, listo para mostrar.
- `apiDownload(path, params)` → `fetch` + `blob()` + nombre desde `Content-Disposition`; dispara la descarga con un `<a download>` temporal y libera el `ObjectURL`.
- Sin axios, sin interceptores, sin reintentos propios (los hace React Query).

## `queryClient.js`

```js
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
```

`staleTime` de 30 s porque el backend ya cachea y los datos nuevos llegan por WebSocket;
no reintentar 4xx porque son errores de validación que no se arreglan solos. El error de *una*
ciudad viene dentro de un 200, así que no dispara reintentos: lo reintenta el usuario desde su tarjeta.

## Query keys

Una pequeña factoría por feature, en su `queries.js`. Las dos ciudades van **siempre** en la key,
en orden A, B.

```js
export const dashboardKeys = {
  all: ["dashboard"],
  comparison: (cities, hours) => ["dashboard", { cities, hours }],
};

export const historyKeys = {
  all: ["history"],
  page: (cities, { cityFilter, dateFrom, dateTo }, page, pageSize) =>
    ["history", { cities, cityFilter, dateFrom, dateTo, page, pageSize }],
};

export const agentKeys = {
  conversations: ["agent", "conversations"],
  messages: (conversationId) => ["agent", "conversations", conversationId, "messages"],
};
```

El filtro `both`/`A`/`B` se traduce a la petición en `history/api.js`
(`both` → `cities=[A, B]`, `A` → `[A]`), pero la key guarda las dos ciudades y el filtro: así
cambiar la ciudad B invalida también la vista "solo A" y no se mezclan cachés de pares distintos.

## Queries y mutations

| Hook | Tipo | Notas |
|---|---|---|
| `useDashboardData(cities, hours)` | `useQuery` | **Sin** `placeholderData`: al cambiar el par, `isPending` → skeletons en tarjetas y gráfico |
| `useWeatherHistory(cities, filters, page, pageSize)` | `useQuery` | `placeholderData: keepPreviousData` → filas previas atenuadas mientras `isPlaceholderData` |
| `useExportCsv()` | `useMutation` | `mutationFn: ({ cities, filters }) => apiDownload("/weather/export/", ...)`, siempre con el par actual |
| `useConversations()` | `useQuery` | Solo `enabled` con el AgentPanel abierto |
| `useCreateConversation()` | `useMutation` | `onSuccess`: invalida `conversations` y selecciona la nueva en `useAgentStore` |
| `useMessages(conversationId)` | `useQuery` | Trae cada respuesta con su run embebido (estado, tools, duración, evidencia) |
| `useSendMessage(conversationId)` | `useMutation` | ver abajo |

No hay `useAgentRun`: el run llega dentro del mensaje.

`useSendMessage`:
- `onMutate`: agrega el mensaje del usuario a `agentKeys.messages(id)` con `setQueryData` (id temporal `"tmp-..."`), para que se vea al instante.
- `onSuccess`: invalida `messages(id)`.
- `onError`: revierte el mensaje temporal y muestra `message.error(error.message)`.

## Stores de Zustand

Pequeños, solo estado de UI. Selecciona con selectores (`useStore((s) => s.x)`), nunca el store entero.

`shared/useComparisonStore.js` es el único que comparten dos features (dashboard e history),
porque las ciudades elegidas mandan sobre ambos. Cambiar el par reinicia los filtros de la
tabla en la **misma** acción, sin `useEffect`:

```js
const initialTableState = { cityFilter: "both", page: 1 };

/** Par de ciudades a comparar y filtros de la tabla del histórico. */
export const useComparisonStore = create(
  persist(
    (set) => ({
      cities: ["Bogota", "Medellin"],
      hours: 24,
      dateRange: null,
      pageSize: 10,
      ...initialTableState,
      setCity: (slot, city) =>
        set((s) => ({ cities: s.cities.with(slot === "A" ? 0 : 1, city), ...initialTableState })),
      swapCities: () => set((s) => ({ cities: [s.cities[1], s.cities[0]], ...initialTableState })),
      setCityFilter: (cityFilter) => set({ cityFilter, page: 1 }),
      setDateRange: (dateRange) => set({ dateRange, page: 1 }),
      setPage: (page) => set({ page }),
    }),
    { name: "weather-comparison", partialize: (s) => ({ cities: s.cities }) },
  ),
);
```

| Store | Estado | Acciones |
|---|---|---|
| `useComparisonStore` | `cities [A, B]`, `hours`, `cityFilter`, `dateRange`, `page`, `pageSize` | `setCity`, `swapCities`, `setCityFilter`, `setDateRange`, `setPage` |
| `useLiveStore` | `status` (`connecting`/`open`/`reconnecting`/`offline`), `attempt`, `nextRetryAt`, `newDataCities: string[]`, `newReadingIds: number[]`, `newReadingsCount`, `lastEventAt` | `setStatus`, `scheduleRetry(attempt, at)`, `markNewData(reading)`, `clearNewReadings` |
| `useAgentStore` | `isOpen`, `conversationId` | `open`, `close`, `selectConversation` |

Solo se persisten las ciudades elegidas (comodidad real al recargar). Nada más.

## WebSocket

`realtime/useWeatherSocket.js`, montado una vez en `AppLayout`.

Conexión:
- `new WebSocket(WS_URL)`; `status` en `useLiveStore`: `connecting` → `open`; al cerrar, `reconnecting`.
- Reconexión con backoff exponencial y jitter: `min(30_000, 1000 * 2 ** attempt) + random(0..500)` ms; `attempt` vuelve a 0 en `onopen`. `scheduleRetry` guarda `attempt` y `nextRetryAt` para la cuenta atrás "Reconectando en 5 s · intento 2".
- Tras **5** intentos fallidos → `offline` ("Sin tiempo real") y se deja de reintentar hasta que el usuario pulse "Reconectar" o vuelva el evento `online`.
- Escucha `window` `online` para reconectar al momento, y `offline` para pasar a `closed` sin reintentar.
- El cleanup del `useEffect` cierra el socket y cancela el timer; un flag `closedByUs` evita reconectar tras desmontar (StrictMode monta dos veces en dev).
- Mensajes que no parsean o con `type` desconocido se ignoran (sin `console.log` en producción).

Al llegar `weather.created`:

```js
/** Refresca dashboard e histórico si la lectura nueva es de una de las ciudades comparadas. */
function handleWeatherCreated(reading) {
  const { cities, page } = useComparisonStore.getState();
  if (!cities.some((city) => sameCity(city, reading.city))) return;

  queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
  queryClient.invalidateQueries({ queryKey: historyKeys.all, refetchType: "active" });
  useLiveStore.getState().markNewData(reading);
}
```

- Se invalida, no se inserta a mano en la caché: el backend devuelve `summary`, `series` y `source` ya resueltos y no vale la pena replicar esa lógica en el cliente.
- No hay bucle: el refetch del dashboard resuelve desde el cache Redis del backend (`source: "cache"`), que no vuelve a insertar ni a emitir.
- `markNewData` programa su propia limpieza a los 10 s.

## Así sí / así no

**Así sí** — la página y el par viven en Zustand y entran en la key; React Query hace el resto:

```jsx
/** Tabla del histórico del par actual, con paginación de servidor. */
export function HistoryTable() {
  const { cities, cityFilter, dateRange, page, pageSize, setPage } = useComparisonStore(
    useShallow((s) => ({ cities: s.cities, cityFilter: s.cityFilter, dateRange: s.dateRange,
                         page: s.page, pageSize: s.pageSize, setPage: s.setPage })),
  );
  const { data, isPending, isPlaceholderData, isError, error, refetch } =
    useWeatherHistory(cities, { cityFilter, dateRange }, page, pageSize);

  if (isPending) return <Skeleton active paragraph={{ rows: 8 }} />;
  if (isError) return <QueryErrorResult error={error} onRetry={refetch} />;

  return (
    <Table
      rowKey="id"
      columns={historyColumns}
      dataSource={data.results}
      loading={isPlaceholderData}
      style={isPlaceholderData ? { opacity: 0.5 } : undefined}
      pagination={{ current: page, pageSize, total: data.count, onChange: setPage }}
      locale={{ emptyText: <Empty description="No hay registros para esos filtros." /> }}
    />
  );
}
```

**Así no** — React Query y `useEffect` peleando por la misma respuesta:

```jsx
const query = useQuery({ queryKey: ["history"], queryFn: fetchHistory });  // key sin ciudades ni página
useEffect(() => {
  if (query.data) useComparisonStore.setState({ rows: query.data.results });  // copia del servidor en Zustand
}, [query.data]);
useEffect(() => { setCityFilter("both"); }, [cities]);  // reinicio en efecto en vez de en la acción
```

**Así no** — reconexión sin límite ni limpieza:

```js
ws.onclose = () => setTimeout(connect, 1000);  // reintenta para siempre, cada segundo, y tras desmontar
```

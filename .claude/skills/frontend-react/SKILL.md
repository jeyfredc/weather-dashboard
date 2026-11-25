---
name: frontend-react
description: Guía para implementar o modificar el frontend del Weather Dashboard (React + Vite + Ant Design + Zustand + TanStack React Query + ECharts). Úsala siempre que vayas a tocar algo dentro de frontend/ — selección e intercambio de ciudades, tarjetas, gráfico, tabla del histórico, export CSV, WebSocket de datos nuevos, estados de carga/error/fallback/primera consulta, responsive o el AgentPanel del chat.
---

# Frontend React — Weather Dashboard

Lee primero `CLAUDE.md` (contrato de API, tabla de `source`, evento WebSocket, variables `VITE_*`,
estilo). Esta skill dice *cómo* construir el frontend. Detalle de estado, caché y WebSocket en
[estado-y-datos.md](estado-y-datos.md).

## Stack

React 18 · Vite 5 · JavaScript (`.jsx`) con JSDoc · antd 5 · @ant-design/icons · zustand 4 ·
@tanstack/react-query 5 · echarts 6 · dayjs (ya viene con antd). Sin más dependencias de UI,
sin CSS-in-JS extra y **sin router**: es una sola página (el dashboard) y el agente es un panel encima.

### Gráficos: ECharts

Se usa **ECharts 6** en `TrendChart` (serie de las dos ciudades) y `CurrentBarsChart` (comparación actual):
- El histórico tiene huecos de horas (solo crece con consultas reales). Los **cortes de eje** (`xAxis.breaks`, ECharts ≥ 6) comprimen esos tramos y se expanden con un clic, en vez de una recta larga que parece un dato.
- Trae zoom (`dataZoom` inside + slider), tooltip por eje y animación del último punto (`effectScatter`) sin código propio.
- Se registran solo los módulos usados desde `echarts/core` y se monta con `useRef` + `ResizeObserver` (hook `shared/useEChart.js`, que también registra los módulos), sin `echarts-for-react`.
- En el tooltip la ciudad se escapa con `format.encodeHTML`: la escribe el usuario y el formatter devuelve HTML.

### Color por posición, no por ciudad

La ciudad **A siempre es azul y la B siempre naranja**, sea cual sea el par. Así, al intercambiar
o cambiar ciudades, el color sigue diciendo "izquierda/derecha". Un solo lugar lo define:

```js
/**
 * Colores de las posiciones A y B a partir de los tokens del tema.
 * @param {import('antd').GlobalToken} token
 */
export function slotColors(token) {
  return { A: token.colorPrimary, B: token.orange };
}
```

Tarjeta, línea del gráfico, chip de la tabla y leyenda usan `slotColors(token)[slot]`. Nunca un mapa `ciudad → color`.

## Estructura por feature

```
frontend/src/
├── main.jsx
├── app/
│   ├── App.jsx               # ConfigProvider + AntApp + AppLayout
│   ├── AppLayout.jsx         # cabecera con ConnectionStatus; DashboardPage; AgentPanel; monta useWeatherSocket
│   ├── providers.jsx         # QueryClientProvider (+ Devtools solo en dev)
│   └── queryClient.js
├── shared/
│   ├── config.js             # API_URL y WS_URL desde import.meta.env
│   ├── http.js               # apiGet, apiPost, apiDownload, ApiError
│   ├── format.js             # formatTemperature, formatDateTime, formatRelative…
│   ├── slotColors.js
│   ├── useComparisonStore.js # Zustand: ciudades A/B y filtros (lo leen dashboard e history)
│   └── types.js              # @typedef WeatherReading, CityResult, AgentMessage…
├── realtime/
│   ├── useWeatherSocket.js   # conexión, reconexión, invalidación de caché
│   ├── useLiveStore.js       # Zustand: estado de conexión y ciudades con datos nuevos
│   └── ConnectionStatus.jsx
└── features/
    ├── dashboard/
    │   ├── api.js · queries.js
    │   ├── DashboardPage.jsx
    │   └── components/       # CityPicker, CitySelect, SlotDot, Panel, CityCard, MobileComparison, SourceTag, CityNotice, FallbackBanner, FirstFetchNotice, CityErrorResult, ComparisonChart, TrendChart, CurrentBarsChart, DashboardSkeleton, TechFooter
    ├── history/
    │   ├── api.js · queries.js
    │   └── components/       # HistoryToolbar, HistoryTable, ExportCsvButton
    └── agent/
        ├── api.js · queries.js · useAgentStore.js
        ├── AgentPanel.jsx    # único componente contenedor del chat
        └── components/       # ConversationSelect, MessageList, AgentMessage, EvidenceChips, RunStrip, ChatInput
```

Reglas:
- Un componente por archivo, nombre del archivo = nombre del componente.
- Una feature no importa componentes de otra. Lo que comparten (ciudades elegidas) vive en `shared/useComparisonStore.js`.
- `api.js` = funciones `fetch` puras; `queries.js` = hooks de React Query y query keys. Los componentes nunca llaman a `fetch` directamente.
- Nada de carpetas `utils/`, `helpers/`, `services/` genéricas ni archivos `index.js` que solo re-exportan.

## Frontera Zustand ↔ React Query

| Va en **React Query** (estado de servidor) | Va en **Zustand** (estado de UI/cliente) |
|---|---|
| `dashboard-data` del par A/B | Ciudades A y B, `hours` |
| Página actual del histórico (`/weather/`) | Filtro de la tabla (`both`/`A`/`B`), rango de fechas, nº de página |
| Descarga del CSV (`useMutation`) | Estado de la conexión WS y ciudades con "datos nuevos" |
| Conversaciones y mensajes (con su run embebido) | AgentPanel abierto/cerrado, conversación seleccionada |
| Envío de mensaje al agente (`useMutation`) | |

Regla de una línea: **si viene del backend, vive en React Query; si solo existe en el navegador, vive en Zustand.**
Nunca copies una respuesta del servidor a un store, ni guardes en React Query cosas que el backend no conoce.
Las **dos ciudades** entran siempre en las query keys del dashboard y del histórico; cambiar una dispara la consulta sin `useEffect`.
Estado que solo le importa a un componente (p. ej. si la franja de un run está desplegada) es `useState` local, no Zustand.

Detalle, query keys y forma de cada store en [estado-y-datos.md](estado-y-datos.md).

## Dashboard (una sola página)

De arriba abajo: `CityPicker` → dos `CityCard` → `ComparisonChart` → tabla del histórico. Botón
"Preguntar al agente" en la cabecera del dashboard.

**`CityPicker`**
- Dos `Select showSearch` (A y B) con texto libre: el usuario escribe cualquier ciudad (Cali, Medellín…). Sugerencias de `TRACKED_CITIES` y de ciudades ya consultadas.
- La opción elegida en uno aparece **deshabilitada** en el otro (`options` con `disabled: city === otherCity`, comparando normalizado).
- Botón de intercambio (`SwapOutlined`, `aria-label="Intercambiar ciudades"`) entre ambos → `swapCities()`.
- Al cambiar o intercambiar: las tarjetas y el gráfico muestran `Skeleton`, la tabla conserva las filas previas atenuadas, el filtro de la tabla vuelve a "Ambas" y el CSV usa ya las ciudades nuevas. Todo eso sale de las query keys y de la acción del store; no hay `useEffect` que lo coordine.

**`CityCard`** (una por `slot`): `Panel` blanco con el punto de color de su posición, nombre en Space Grotesk, "lectura 10:42", `SourceTag` a la derecha y un recuadro tintado por métrica (A `#F5F7FC`, B `#FCF6F2`, ámbar si es dato guardado). Los avisos de respaldo y primera consulta van **sobre las tarjetas**, uno por ciudad afectada (`CityNotice`):

| `source` | `SourceTag` | Además |
|---|---|---|
| `cache` | Pastilla gris "Cache Redis · TTL 10 min" | — |
| `api` | Pastilla gris "API OpenWeather" | — |
| `first_fetch` | Pastilla azul "API · primera consulta" | `FirstFetchNotice` sobre las tarjetas: "Cali se consultó por primera vez y quedó guardada en la base de datos. Su histórico empieza hoy 10:44: la serie se dibujará cuando haya más lecturas." |
| `db_fallback` | Pastilla ámbar "BD · dato de ayer 21:10" | `FallbackBanner` sobre las tarjetas: "OpenWeather no respondió para Cartagena. Mostramos el último dato guardado (ayer 21:10). Reintentamos automáticamente cada minuto; la otra ciudad no se ve afectada." |

Si la ciudad viene con `status: "error"`, su tarjeta muestra `CityErrorResult` (`Result status="warning"`, `error.detail`, "Código de referencia: WX-7F3A2C" con `Typography.Text copyable`, botón "Reintentar" → `refetch`). **La otra tarjeta se ve normal.** El banner y la etiqueta son por ciudad, nunca globales.

**Gráficos** (HU-04), dos componentes:
- `TrendChart` (ECharts): "Serie temporal · últimas 24 h" con `Segmented` de métrica, leyenda arriba con "Unidad: °C", eje X en hora local con los tramos sin lecturas de más de 2 h (o 1/12 de la ventana) comprimidos y etiquetados "03:27–11:54". A en línea continua, **B en línea discontinua** (`lineStyle.type: [7, 4]`), además del color. Solo el último punto de cada serie lleva círculo; el que llegó por WS late (`effectScatter`). Tooltip con cada ciudad y la diferencia A − B si midieron a la vez. Zoom (Ctrl + rueda, arrastre y barra) solo en `>= md`: en móvil arrastrar debe desplazar la página.
- `CurrentBarsChart` (ECharts): "Comparación entre ciudades · ahora", barras horizontales animadas, **un bloque (grid) por métrica, cada uno con su propia escala fija** (temperatura 0–35 °C, humedad 0–100 %, viento 0–6 m/s; se amplía si un valor la supera). Al lado de `TrendChart` en `>= lg`.
- Ciudad en `db_fallback`: tramo sombreado (`markArea` color de aviso) desde `observed_at` hasta ahora, con la nota "sin datos desde 10:17".
- Ciudad con una sola lectura (`first_fetch`): se dibuja el punto y la nota "Se necesitan al menos 2 lecturas para dibujar la serie; aparecerá sola cuando lleguen datos."
- Ciudad en error: sin línea, y la leyenda lo indica.

**Histórico** (feature `history`, debajo del gráfico)
- `HistoryToolbar`: `Segmented` "Ambas · Cali · Medellín" (valores `both`/`A`/`B`, etiquetas con el nombre real y el punto de color), `DatePicker.RangePicker` (máx. 31 días, `disabledDate`), `ExportCsvButton`.
- `HistoryTable`: `Table` con **paginación de servidor** (`current`, `pageSize`, `total: data.count`), `rowKey="id"`, columna ciudad con el color de su slot. Con `placeholderData: keepPreviousData`, mientras `isPlaceholderData` la tabla se atenúa (`style={{ opacity: 0.5 }}`) y `loading` está activo: el usuario ve que son filas viejas.
- `ExportCsvButton` (HU-07): el texto dice qué exporta ("Exportar CSV · Ambas" / "· Medellín"); estados: "Generando CSV…" (bloqueado), deshabilitado con "No hay datos para exportar con este filtro." si `count === 0`, error con Reintentar, y tras descargar un `Tag` "Descargado · weather_bogota_2026-11-24.csv".
- Pie técnico bajo la tabla (como el prototipo): fuente, cache Redis TTL 10 min por ciudad, 10 por página, `/ws/weather/`, Celery opcional. Texto estático, ayuda en el video.

Textos, estados y ejemplos exactos de cada componente: `docs/prototipo-estados.md`. Úsalos tal cual.

## AgentPanel

El chat es **pequeño** y no tapa el dashboard en desktop. Es **un único componente contenedor**
`AgentPanel`; no hay página de agente ni panel lateral de run.

- Desktop (`>= md`): `Drawer placement="right" width={400} mask={false}`, abierto con el botón "Preguntar al agente" del dashboard. El dashboard sigue usable detrás.
- Mobile (`< md`): el mismo `AgentPanel` con `width="100%"`, abierto con un `FloatButton` (`MessageOutlined`). El botón flotante se oculta con el panel abierto.
- Abierto/cerrado: `useAgentStore` (`isOpen`, `open`, `close`).
- Cabecera: `ConversationSelect` (`Select size="small"` con las conversaciones, la más reciente arriba) + botón "Nueva".
- Cuerpo: `MessageList` con scroll propio; al llegar un mensaje se baja al final.
- Cada respuesta del asistente (`AgentMessage`) lleva:
  - `EvidenceChips`: un `Tag` por evidencia ("Cali · 168 registros · 17–23 nov"). Es lo que demuestra que la respuesta sale de la BD.
  - `RunStrip`: "Run completado · 2 tools · 2,1 s" + "Ver tools / Ocultar tools". Se despliega (`useState` local) con la vista breve: `✓ consultar_clima ciudad=Bogotá · 17/11–24/11 → 1.008 filas`. Sin JSON crudo.
  - Badge de estado arriba de la respuesta cuando no es éxito ("Se abstuvo · sin datos", "Necesita aclaración", "Error de herramienta", "Error").
- Colores del run (HU-13): gris "En cola" y azul "Ejecutando" (estados del cliente mientras la mutación está pendiente), verde `succeeded`, ámbar `abstained`, violeta `needs_clarification`, rojo `failed`.
- Mientras el run está en curso: burbuja con skeleton "Consultando el histórico…" y el input muestra "Esperando la respuesta…".
- `needs_clarification`: botones de respuesta rápida con `run.suggestions`; al pulsar uno se envía como mensaje.
- Error del LLM (HU-16): "El asistente no está disponible en este momento. Tu pregunta quedó guardada." + Reintentar (reenvía) + "ref. run_7c21".
- Conversación vacía: "Pregunta sobre el clima guardado", qué datos hay y 2 preguntas sugeridas como botones.
- Cabecera: "Agente del clima" + `Tag` "solo histórico guardado" + cerrar.
- `ChatInput`: `Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }}`, placeholder "Ej.: humedad máxima en Medellín el 20 de nov.", enviar 44×44 px; deshabilitado mientras la mutación está pendiente; Enter envía, Shift+Enter salto de línea. Ayuda bajo el campo: "Pregunta por ciudad, fechas y métrica (promedio, mínimo o máximo)."
- Sin LLM configurado (503 `llm_no_configurado`): `Result` dentro del panel explicando que falta `LLM_MODEL`/key en `.env`; el dashboard no se entera.

## Estados: carga, vacío, error, éxito, fallback

Cada vista que consume datos resuelve todos, en este orden:

| Estado | Cómo se ve |
|---|---|
| Carga inicial o par nuevo (`isPending`) | `Skeleton active` con la forma de tarjetas y gráfico. Nada de `Spin` a pantalla completa |
| Paginando/filtrando la tabla (`isPlaceholderData`) | Filas previas atenuadas + `loading` de la tabla |
| Error de la petición (`isError`) | `Result status="warning"` con `error.message` y "Reintentar" → `refetch()` |
| Error de una ciudad (`status: "error"`) | `CityErrorResult` en su tarjeta; la otra normal |
| Vacío | `Empty` con texto del dominio: "No hay registros de Medellín en ese rango." |
| Primera consulta | Tarjeta normal + `FirstFetchNotice` + serie de un punto con nota |
| Fallback | Tarjeta normal + `SourceTag` "BD · dato de …" + `FallbackBanner` |
| Éxito | El contenido |

Errores de mutaciones (export, enviar mensaje): `message.error(...)` vía `App.useApp()`, no `alert()`.

## Responsive

- `Grid.useBreakpoint()` para decidir layout; `Row`/`Col` con `xs={24} md={12}` para las dos tarjetas.
- `< md` (HU-09): `CityPicker` en **una fila** (A · intercambio · B, como el prototipo); en lugar de dos tarjetas, **una fila por métrica con A y B en columnas** y una fila "Origen" al pie (`MobileComparison`); gráfico de 190 px; la tabla pasa a **lista de tarjetas** (`List` con paginación `simple`); AgentPanel a pantalla completa con `FloatButton` "Preguntar al agente".
- `>= md`: tarjetas lado a lado, gráfico de 240 px, AgentPanel de 400 px. Tema del prototipo en `shared/theme.js` (Inter + Space Grotesk, fondo `#F5F6F8`, bordes `#E3E6EB`, radios 8/12, botones primarios oscuros).
- Prueba a 375 px y 1280 px antes de dar algo por terminado.

## Datos nuevos en tiempo real

`useWeatherSocket` se monta **una vez** en `AppLayout`. Al recibir `weather.created`:
1. Si la ciudad es A o B, invalida el dashboard y el histórico del par actual (ver [estado-y-datos.md](estado-y-datos.md#websocket)); si no, lo ignora.
2. Marca la ciudad y el id en `useLiveStore` → `Tag color="green"` "Nuevo · 10:42" en su tarjeta y en la fila de la tabla; se limpia a los 10 s.
3. Suma al contador y muestra el aviso "2 lecturas nuevas · 10:42". Si la tabla no está en la página 1, el aviso lleva "Ver", que vuelve a la página 1 (no se mueve la tabla bajo el cursor).

`ConnectionStatus` en la cabecera (HU-06), pastilla con punto de color:
"Conectando…" (gris) · "En vivo" (verde) · "Reconectando en 5 s · intento 2" (ámbar, cuenta atrás) ·
"Sin tiempo real" (rojo) + botón "Reconectar" tras 5 intentos fallidos.

Si alguna ciudad está en `db_fallback`, `useDashboardData` usa `refetchInterval: 60_000` (el banner
dice "Reintentamos automáticamente cada minuto"); con todo en `cache`/`api`, sin intervalo.

## Estilo (además de `CLAUDE.md §7`)

**JSDoc en español** en cada componente, hook, store y función exportada: qué hace y, si no es
obvio, `@param`/`@returns`. Los tipos del dominio se declaran una vez con `@typedef` en `shared/types.js`.

**Así sí** — hook pequeño, nombre del dominio, la key incluye las dos ciudades:

```jsx
/**
 * Datos de comparación del par de ciudades elegido.
 * @param {[string, string]} cities Ciudades en posición A y B.
 * @param {number} hours Ventana de la serie, en horas.
 */
export function useDashboardData(cities, hours) {
  return useQuery({
    queryKey: dashboardKeys.comparison(cities, hours),
    queryFn: () => fetchDashboardData(cities, hours),
    enabled: cities.every(Boolean),
  });
}
```

**Así no** — fetch en `useEffect`, estado de servidor duplicado en Zustand, sin estados de error:

```jsx
export default function Dashboard() {
  const { data, setData } = useStore();   // respuesta del backend guardada en Zustand
  // fetch data
  useEffect(() => {
    fetch(`http://localhost:8000/api/dashboard-data/?cities=${a},${b}`)  // URL hardcodeada
      .then((r) => r.json())
      .then((d) => { console.log(d); setData(d); });  // sin manejo de error
  }, [a, b]);
  return <div>{data && data.cities.map((c) => <div>{c.city}</div>)}</div>;  // sin key, sin loading
}
```

**Así sí** — la tarjeta decide por `source` y `slot`, no por el nombre de la ciudad:

```jsx
/** Tarjeta de una ciudad con su lectura actual, su origen y los avisos que correspondan. */
export function CityCard({ result }) {
  const { token } = theme.useToken();
  const isNew = useLiveStore((s) => s.newDataCities.includes(result.city));

  if (result.status === "error") return <CityErrorResult result={result} />;

  return (
    <Card
      title={result.city}
      style={{ borderTop: `3px solid ${slotColors(token)[result.slot]}` }}
      extra={<Space>{isNew && <Tag color="green">Nuevo</Tag>}<SourceTag source={result.source} /></Space>}
    >
      {result.source === "db_fallback" && <FallbackBanner city={result.city} observedAt={result.observed_at} />}
      {result.source === "first_fetch" && <FirstFetchNotice />}
      <WeatherStatistics reading={result.current} />
    </Card>
  );
}
```

**Así no** — color por ciudad y abstracción genérica sin segundo uso:

```jsx
const CITY_COLORS = { Bogota: "#1677ff", Madrid: "#fa8c16" };  // Cali + Medellín quedan sin color

// Generic reusable data card component
export const GenericDataCard = ({ config, data, renderers, options = {} }) => {
  // Map over config fields
  return config.fields.map((field) => renderers[field.type]?.(data[field.key], options));
};
```

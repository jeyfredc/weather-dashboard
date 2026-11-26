# Progreso

Memoria entre sesiones de Claude Code. Se actualiza al cerrar cada fase.
Breve: estado, no historia.

## Estado de fases

| # | Fase | Estado | Tiempo | Commit |
|---|---|---|---|---|
| 1 | Docker y esqueleto | hecho | _anótalo tú_ | `0d074cb`, `82ebe8c`, `e82206f` |
| 2 | Backend del clima | hecho | _anótalo tú_ | `9aaf37c`, `d4e70de` |
| 3 | WebSocket | hecho | _anótalo tú_ | `3021bbe` |
| 4 | Frontend dashboard | hecho | _anótalo tú_ | `55c50a8`, `e6c59d7` (ajuste al prototipo) |
| 5 | Frontend histórico + tiempo real | hecho | _anótalo tú_ | `39ac72e`, `d014d46` |
| 6 | Agente backend | hecho · eval 6/6 (1 omitido) | _anótalo tú_ | `c46188e`, `309c24a`, `4f15c87` |
| 7 | Agente frontend | hecho (+ hora local del agente en backend) | _anótalo tú_ | `3f9cb8b` (backend), `1665ad8` |
| 8 | Entrega | hecho · eval 6/6 (1 omitido) · falta el video | | `6a6e139`, `793cdf0` |

## En curso

_Nada en curso._ (Fase, paso actual, archivos tocados, qué falta.)

## Siguiente paso

Grabar el video y repasar a mano el checklist de `CLAUDE.md §10`. Ver Pendientes.

## Decisiones tomadas durante el desarrollo

- 2026-11-24 · Solo `backend` recibe `env_file: .env`; `db` y `frontend` toman sus variables por interpolación de compose · el contenedor de Vite no debe tener claves en su entorno.
- 2026-11-24 · **Sin seed ni datos sintéticos** (lo pidió el usuario): todo dato viene de OpenWeather. Se quitaron `seed_weather` y `SEED_DEMO_DATA`. Sin key, las ciudades sin filas salen con error y `reference`. El eval del agente compara contra un `aggregate` del ORM al momento de correrlo (ver `agente.md`).
- 2026-11-24 · La fila se guarda con el nombre **pedido y normalizado**, no con el `name` de OpenWeather · si se guardara "Medellín" (de OpenWeather), una consulta por "Medellin" no encontraría su histórico. Va al README › Decisiones.
- 2026-11-24 · Invalidar el histórico cacheado con `delete_many` sobre las 168 claves posibles en lugar de `delete_pattern` · funciona en locmem (tests) y evita el SCAN de Redis.
- 2026-11-24 · Fechas del histórico y del export como días (`YYYY-MM-DD`, inclusivos, UTC); el export exige el rango · más simple para los selectores de fecha del front.
- 2026-11-24 · `USE_I18N=True` para que los mensajes de validación de DRF salgan en español; los errores 400 usan `code: invalid_params`.
- 2026-11-24 · `settings.py` solo lee las variables que ya se usan (Django, Postgres, Redis, CORS) · las de OpenWeather (ya leídas) y LLM entran con su fase.
- 2026-11-24 · `HealthView` responde 503 `dependency_unavailable` si falla BD o Redis · el healthcheck de compose necesita un fallo real.
- 2026-11-24 · El `Dockerfile` del backend quita CRLF de `entrypoint.sh` · el repo se trabaja en Windows.
- 2026-11-24 · `on_commit(..., robust=True)` para el broadcast · si Redis cae después de guardar, la lectura ya está en BD: se loguea el fallo del WebSocket y la petición responde normal.
- 2026-11-24 · El `timestamp` del evento WS usa el `DateTimeField` de DRF · mismo formato (`...Z`) que la API REST.
- 2026-11-24 · Sugerencias del `CitySelect`: lista fija (Bogota, Medellin, Cali, Cartagena, Barranquilla, Bucaramanga) más lo escrito si es válido · `TRACKED_CITIES` es del backend y no hay endpoint de ciudades consultadas. Va al README › Decisiones.
- 2026-11-24 · El front normaliza la ciudad como el backend (trim + mayúscula inicial, conservando tildes) para que `sameCity` deshabilite la misma ciudad en el otro selector.
- 2026-11-24 · `useComparisonStore` solo tiene `cities`, `hours`, `setCity` y `swapCities`; el estado de la tabla entra en la fase 5.
- 2026-11-24 · `TrendChart` une las series en filas `{ time, A, B }` con `connectNulls` y pone ticks fijos en la ventana de 24 h · con escala de tiempo Recharts solo marcaba los instantes con datos.
- 2026-11-24 · `vite.config.js` con `watch.usePolling` · en Docker sobre Windows el bind mount no propaga los cambios y Vite servía archivos viejos.
- 2026-11-24 · `apiGet` convierte el fallo de red en `ApiError(0, 'network_error', ...)` · el `TypeError` del navegador no es legible.

- 2026-11-25 · **El prototipo de Claude Design manda en lo visual** (lo pidió el usuario): etiquetas de origen "Cache Redis · TTL 10 min", "API OpenWeather", "API · primera consulta", "BD · dato de …" (cambiadas también en `CLAUDE.md §3` y la skill); cabecera "Clima Comparado"; en móvil los selectores van en una fila, no en columna.
- 2026-11-25 · Tema en `shared/theme.js` (Inter + Space Grotesk por Google Fonts en `index.html`, paleta del prototipo, botones primarios oscuros); `Panel` es el bloque blanco común de tarjetas y gráficos.
- 2026-11-25 · Los avisos de respaldo y de primera consulta van sobre las tarjetas, uno por ciudad afectada, con el nombre de la ciudad · así los muestra el prototipo; siguen siendo por ciudad.
- 2026-11-25 · `CurrentBarsChart` con barras `div` y escala fija por métrica (35 °C, 100 %, 6 m/s, ampliable) en lugar de Recharts · son dos valores por métrica y así se ve en el prototipo.

- 2026-11-25 · Export sin rango elegido = últimos 31 días (UTC) · el backend exige rango y 31 días es su máximo; el botón lo dice en un tooltip. Va al README › Decisiones.
- 2026-11-25 · Los días del filtro y del export se mandan tal cual y el backend los lee como días UTC · tabla y CSV coinciden entre sí; de noche en Colombia una lectura puede caer en el día UTC siguiente. Va a Limitaciones.
- 2026-11-25 · `CORS_EXPOSE_HEADERS = ["Content-Disposition"]` · sin eso el front no puede leer el nombre del CSV (test en `test_history.py`).
- 2026-11-25 · `Panel` y `SlotDot` pasan a `shared/` y `TechFooter` a `app/` · ahora también los usa el histórico y una feature no importa componentes de otra. `AppLayout` compone dashboard + histórico + pie y monta `useWeatherSocket`.
- 2026-11-25 · `useLiveStore` guarda `newReadings: [{ id, city, timestamp }]` en lugar de `newDataCities` + `newReadingIds` · al expirar una lectura (10 s) se quita por id sin borrar otra más reciente de la misma ciudad. `useNewReading(city)` es el selector de las tarjetas.
- 2026-11-25 · El aviso "N lecturas nuevas" va sobre la tabla y dura hasta cerrarlo o pulsar "Ver"; la etiqueta Nuevo dura 10 s.
- 2026-11-25 · `ExportCsvButton` se monta con `key` por par + filtros · al cambiarlos desaparece el "Descargado" anterior sin `useEffect`. Las filas del CSV se cuentan en el cliente sobre el blob.
- 2026-11-25 · Reintento del WS: `min(30 s, 1 s·2^n) + azar`; en un reintento no se pisa el estado `reconnecting` (la pastilla conserva el intento).

- 2026-11-25 · Las tools buscan la ciudad por su **nombre guardado sin mirar tildes ni mayúsculas** (`stored_city_name`: "Bogotá" → "Bogota") · el LLM escribe con tildes y la fila se guarda con lo que tecleó el usuario. Va al README › Decisiones.
- 2026-11-25 · `hasta` con fecha sola (`2026-11-24`) significa hasta las 23:59:59 de ese día; fechas sin zona = UTC · "del 17 al 24" debe incluir el 24.
- 2026-11-25 · El run nace `failed` y se actualiza al terminar · si el proceso muere a mitad, nunca queda como exitoso. Sin estado `running`: la vista es síncrona.
- 2026-11-25 · `AgentRun` añade `reference` (`run_` + 4 hex) y `suggestions` (ciudades con datos, solo en `needs_clarification`); la evidencia trae `id_min`/`id_max` para el chip "IDs 241…1247".
- 2026-11-25 · Cualquier error de tool (`argumentos_invalidos`, `tool_desconocida`, `error_interno`) deja el run `failed` aunque el LLM se corrija después; el prompt le pide no reintentar adivinando.
- 2026-11-25 · Error del LLM: no se crea mensaje del asistente; responde `{detail, code, run_reference}` con 503/504/429/502. Reintentar reenvía la pregunta y crea otro mensaje de usuario (queda duplicada en el historial). `AuthenticationError` (clave inválida) → 502 `llm_error`. Se loguea solo el tipo de excepción, nunca su texto.
- 2026-11-25 · Sin `temperature` en la llamada a LiteLLM (cada proveedor usa su valor por defecto) · con Gemini 3, `temperature=0` degrada el razonamiento y puede causar bucles (aviso de LiteLLM). Se quitó también `drop_params`, que solo hacía falta por eso. Logger `LiteLLM` en WARNING y `suppress_debug_info` para no ensuciar los logs.
- 2026-11-25 · LLM de desarrollo: **`gemini/gemini-3.5-flash-lite`** (Google AI Studio, capa gratuita). Descartados: `gemini-flash-latest` (503 "high demand" constante), `gemini-2.5-flash-lite` (no disponible para cuentas nuevas) y `gemini-3.5-flash` (la capa gratuita solo da **20 peticiones/día** y 5/min; se agotó con un par de evals). Va al README (modelo usado y cómo cambiarlo) y a Limitaciones (cuota gratuita y 503 por demanda).
- 2026-11-25 · `LLM_MAX_RETRIES=2` (`num_retries` de LiteLLM) · el free tier de Gemini devuelve 503 transitorios; sin reintento el usuario veía "asistente no disponible" a menudo. Mismo criterio que `OPENWEATHER_MAX_RETRIES`. Variable nueva en `.env.example`; va al README. `run_agent_eval --pausa N` espera entre casos para no chocar con el límite por minuto.
- 2026-11-25 · Contrato para la fase 7: `GET /agent/conversations/` → lista sin paginar (50 más recientes; el título es la primera pregunta). `GET …/messages/` → lista de mensajes; los del asistente con `run: {id, reference, status, model, duration_ms, tool_count, error_code, suggestions, evidence[{ciudad, metrica, desde, hasta, conteo, id_min, id_max, historico_desde}], tool_calls[{name, arguments_summary, result_summary, is_error}]}`. `POST …/messages/ {content, timezone?}` → 201 `{message, run}` (`timezone` se añadió en la fase 7).
- 2026-11-25 · `run_agent_eval` borra la conversación de cada caso al terminar (no ensucia el selector) y guarda `evals/resultados.json` solo al correr todos los casos. El backend no tiene bind mount: copiarlo con `docker compose cp backend:/app/agent/evals/resultados.json backend/agent/evals/`.
- 2026-11-25 · Arreglo transversal: `config/exceptions.py` convertía el `Http404` de `get_object_or_404` en un 500 (no tiene `.detail`); ahora responde 404 `not_found`.
- 2026-11-25 · `litellm==1.110.4` + `pydantic==2.14.4` fijados en `requirements.txt` (están en la lista de la skill).

- 2026-11-25 · Fase 7: `useAgentStore.conversationId = null` significa "la más reciente"; si la elegida ya no existe (p. ej. la borró el eval) se muestra la más reciente. Sin conversaciones, la primera pregunta crea una al enviarse; "Nueva" la crea al momento y se deshabilita si la actual está vacía · así no se acumulan conversaciones vacías.
- 2026-11-25 · `useSendMessage`: la pregunta se añade al instante (`tmp-…`); si falla por validación o red se quita, y si falla el LLM se queda (el backend ya la guardó). `onSettled` devuelve la promesa de invalidación · la mutación sigue pendiente hasta tener la respuesta en la lista, sin un instante con la pregunta sola.
- 2026-11-25 · Sin streaming no hay progreso real por tool: mientras el run está en curso solo se muestra "Ejecutando · ✓ Pregunta recibida · ⟳ Consultando el histórico…" con skeleton (no "En cola" ni el paso a paso del prototipo). Va a Limitaciones.
- 2026-11-25 · El error de tool no trae un botón con la corrección (el backend no la devuelve estructurada): la propone el texto del LLM y la franja muestra `✕ tool · argumentos inválidos · …`. Va a Limitaciones.
- 2026-11-25 · Error del LLM: bloque rojo dentro del chat con el mensaje del backend, "ref. run_xxxx" copiable y Reintentar (reenvía la pregunta). `llm_no_configurado` dice que falta `LLM_MODEL`/`LLM_API_KEY` y no ofrece Reintentar. Los demás errores del envío van a `message.error`.
- 2026-11-25 · Respuestas rápidas de aclaración = `run.suggestions` (ciudades con datos); al pulsar una se envía como mensaje y el runner la entiende por el historial. Ejemplos de la conversación vacía con las ciudades A y B del dashboard.
- 2026-11-25 · Fechas de la evidencia como días UTC (se corta la fecha ISO, sin pasar a hora local), igual que el resto de la app · si no, "histórico desde" salía un día antes que el texto del agente.
- 2026-11-25 · Cifras en negrita: el texto del LLM se parte por `**…**`; sin librería de Markdown. `formatInteger` usa `useGrouping: 'always'` porque en español 1008 no se agrupa por defecto.
- 2026-11-25 · Arreglo del agente (backend), visto al probar la fase 7: el prompt de sistema llevaba solo la fecha y el LLM inventaba la hora al resolver "las últimas 3 horas" (buscó 13:46–16:46 UTC siendo las 13:10 → 0 lecturas y abstención falsa). Ahora lleva fecha y hora UTC (`2026-11-25T13:10Z`), con test. `MAX_ITERATIONS` 4 → 6: "el clima de Bogotá" son 1 consulta + 3 estadísticas + la respuesta, y con 4 terminaba en `max_iteraciones`.
- 2026-11-25 · `POST …/messages/` acepta `timezone` opcional (IANA, p. ej. `America/Bogota`; por defecto `UTC`; validado con `zoneinfo`, 400 si no existe). El front manda la del navegador (`Intl…resolvedOptions().timeZone`) y el prompt lleva la hora UTC y la local · el usuario dice "hoy" o "a las 7" en su hora y el agente responde en hora local; las tools siguen en UTC. Va al README (diseño del agente) y al contrato de `agente.md`.
- 2026-11-25 · Componentes extra respecto a la skill: `AskAgentButton` (botón de cabecera en desktop, `FloatButton` en móvil, en `AppLayout`), `StatusPill`, `PendingReply`, `LlmErrorReply`, `EmptyConversation` y `runStatus.js` (texto y tono de cada estado). Tono `violet` en `TONES` para "Necesita aclaración".

- 2026-11-25 · Fase 8: **`tenacity==9.2.1` en `requirements.txt`** · LiteLLM lo necesita para `num_retries`; sin él, el primer 503 transitorio de Gemini terminaba en `Exception: tenacity import failed` (no es `OpenAIError`, así que el chat daba 500). Los reintentos de `LLM_MAX_RETRIES` nunca habían funcionado. Lo destapó el eval.
- 2026-11-25 · Fase 8: Celery **no se implementa** (opcional); `TRACKED_CITIES` queda en `.env.example` documentada como reservada y sin leer. Bundle > 500 kB y chips de evidencia en días UTC van a Limitaciones, sin cambios.
- 2026-11-25 · Fase 8: la verificación desde cero se hace sobre un `git clone` limpio en el scratchpad con `docker compose -p wd-fresh` · así no hay `.env` y no se borra el volumen con las lecturas reales (las necesita el eval y la demo).
- 2026-11-25 · Deploy en **Render** (Blueprint `render.yaml` + `Dockerfile.deploy`): un solo servicio web que compila el front y lo sirve con WhiteNoise, Postgres y Key Value gratis en `virginia` · un único origen evita CORS con credenciales y el sitio estático de Render no admite autenticación básica. Heroku descartado (sin plan gratuito).
- 2026-11-25 · Autenticación básica como **middleware ASGI** (`config/basic_auth.py`, 8 tests) sobre HTTP y WebSocket; `/api/health/` abierto para el healthcheck; apagada si `BASIC_AUTH_PASSWORD` está vacía. `ALLOWED_HOSTS` añade `RENDER_EXTERNAL_HOSTNAME`; `entrypoint.sh` escucha en `$PORT`; `WS_URL` acepta una ruta relativa (`/ws/weather/` → `wss://host/...`). Verificado con la imagen de deploy en local (PORT=10000, DEBUG=0): sin credenciales 401/403, con credenciales 200/101, health 200, ~230 MB de RAM.

## Pendientes y deuda conocida

- Grabar el video (antes: que Cali no tenga filas y que Cartagena tenga una).
- Opcional: mañana, con lecturas de un día completo anterior, repetir `run_agent_eval --pausa 20` para evaluar `max_viento_medellin` (hoy sale omitido porque las primeras lecturas ya son del 25/11 UTC) y actualizar el README.
- Tras un error del LLM, "Reintentar" crea otro mensaje de usuario con la misma pregunta (en README › Decisiones).
- `agente.md` (skill backend) no recoge el campo `timezone` del POST ni `MAX_ITERATIONS = 6`; actualízala tú.
- La skill `frontend-react` no lista los componentes extra del agente (ver Decisiones); actualízala si quieres que coincida.
- `CLAUDE.md §4` y `docs/prototipo-estados.md › Datos de la demo` siguen mencionando el perfil `celery`, que no existe.

## Cómo verificar lo hecho

**Fase 1**
```bash
docker compose down -v && docker compose up --build -d   # sin .env
docker compose ps                                        # 4 servicios healthy
curl localhost:8000/api/health/                          # {"status":"ok"}
docker compose exec backend python manage.py test
docker compose exec backend sh -c "ruff check . && ruff format --check ."
docker compose exec frontend npm run lint
```
Abrir <http://localhost:5173>: cabecera "Weather Dashboard" y un `Empty` de AntD.

**Fase 2** · verificada el 2026-11-25 con API real: Cali y Medellín respondieron `status=200` (80–300 ms) y quedó 1 fila de cada una (`first_fetch`). Los pasos `cache`, `api` y `db_fallback` se probaron a mano con los comandos de abajo.
```bash
docker compose up --build -d
docker compose exec backend python manage.py test          # 24 tests
curl "localhost:8000/api/dashboard-data/?cities=Cali,Medellin"   # sin key: error con reference por ciudad
curl "localhost:8000/api/weather/?cities=Cali,Medellin&page_size=5"
curl -i "localhost:8000/api/weather/export/?cities=Cali&date_from=2026-11-20&date_to=2026-11-24"
```
Con `OPENWEATHER_API_KEY` en `.env` (recrear con `docker compose up -d backend`): primera petición → `first_fetch`, la siguiente → `cache`;
tras `docker compose exec redis redis-cli FLUSHDB` → `api`. Con una key inválida + `FLUSHDB` → `db_fallback`; una ciudad sin filas (Cartagena) → error con `reference`.

**Fase 3** · verificada el 2026-11-24: 29 tests (5 nuevos en `test_realtime.py`); handshake real 101 con `Origin: http://localhost:5173` y 403 con un origen ajeno; `broadcast_weather_created` publica por Redis sin error.
```bash
docker compose up --build -d backend
docker compose exec backend python manage.py test weather.tests.test_realtime
curl -s -o /dev/null -w "%{http_code}\n" -H "Connection: Upgrade" -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
  -H "Origin: http://localhost:5173" --max-time 3 localhost:8000/ws/weather/   # 101
```

**Fase 4** · verificada el 2026-11-24 con capturas headless (Edge + DevTools) a 1280 y 375 px: tarjetas lado a lado en desktop y filas por métrica en móvil, sin scroll horizontal; `first_fetch` con aviso y nota de "al menos 2 lecturas"; `db_fallback` (simulado en el navegador) con banner, etiqueta "Dato guardado" y tramo sombreado; ciudad inexistente (`Zzqxw`) con error, `reference` y Reintentar, y la otra ciudad normal. Lint y build limpios.

**Ajuste visual al prototipo** · verificado el 2026-11-25 con capturas a 1280 y 375 px: par real (Bogotá/Medellín), respaldo simulado + ciudad inexistente, y esqueleto de carga (petición colgada a propósito). Sin scroll horizontal. Nota: en capturas headless de página completa el gráfico de líneas que queda fuera de la ventana a veces sale en blanco; el DOM tiene las curvas (comprobado), es el pintado de la captura.
```bash
docker compose up -d --build -V frontend     # -V renueva el volumen de node_modules (hay dependencias nuevas)
docker compose exec frontend npm run lint
```
Abrir <http://localhost:5173>: cambiar una ciudad (skeleton y luego tarjetas), intercambiar (el color sigue a la posición), escribir una ciudad libre (p. ej. "Pereira") y una inexistente para ver el error por ciudad. Probar a 375 px con las DevTools.

**Fase 5** · verificada el 2026-11-25 con Edge headless por DevTools contra el stack real (script en el scratchpad, no versionado): "En vivo" al cargar; `weather.created` → "Nuevo · 07:03" en tarjeta y fila, anillo en el último punto y aviso "1 lectura nueva"; la etiqueta desaparece a los 10 s; con `pageSize` forzado a 3 y 2 s de latencia, la página 2 se pinta atenuada (opacidad 0,5) con las filas previas; en página 2 el aviso trae "Ver" y vuelve a la 1; filtro Medellin → "Exportar CSV · Medellin" y descarga `weather_medellin_2026-10-26_2026-11-25.csv · 4 filas`; intercambiar devuelve el filtro a "Ambas"; backend parado → "Reconectando en N s · intento k" → "En vivo" al volver; tras 5 fallos "Sin tiempo real" sin reintentar hasta pulsar Reconectar. A 375 px: lista de tarjetas, paginación simple, sin scroll horizontal. 30 tests, ruff, eslint y build limpios.
```bash
docker compose up -d --build backend
docker compose exec backend python manage.py test weather.tests.test_history
# Emite un weather.created con la última fila guardada, sin insertar nada (para ver "Nuevo" y el aviso):
docker compose exec backend python manage.py shell -c "from weather.models import WeatherData; from weather.realtime import broadcast_weather_created; broadcast_weather_created(WeatherData.objects.latest('timestamp'))"
docker compose stop backend    # pastilla ámbar con cuenta atrás; `docker compose start backend` vuelve a "En vivo"
```

**Fase 6** · verificada el 2026-11-25. Sin clave: 56 tests (26 nuevos en `agent/tests/`, LLM siempre mockeado), ruff limpio; `POST messages` → 503 `llm_no_configurado` con `run_reference` y la pregunta guardada; conversación inexistente → 404 `not_found`; `run_agent_eval` sin clave → código 1. Con `gemini/gemini-3.5-flash-lite`: **eval 6/6 = 100 % (1 omitido: `max_viento_medellin`, no hay lecturas de "ayer")**; resultado en `backend/agent/evals/resultados.json`. Corrió con `--pausa 20` y `LLM_MAX_RETRIES=2`.
```bash
docker compose up -d --build backend
docker compose exec backend python manage.py test agent
curl -s -X POST localhost:8000/api/agent/conversations/ -H 'Content-Type: application/json' -d '{}'
curl -s -X POST localhost:8000/api/agent/conversations/1/messages/ -H 'Content-Type: application/json' -d '{"content":"Temperatura promedio en Bogota"}'
# Con LLM_API_KEY en .env y lecturas reales de Bogota y Medellin:
docker compose exec backend python manage.py run_agent_eval --pausa 20   # capa gratuita de Gemini; o --case avg_temp_bogota
```


**Fase 7** · verificada el 2026-11-25 con Edge headless por DevTools contra el stack real y `gemini/gemini-3.5-flash-lite` (script en el scratchpad, no versionado). Desktop 1280 px: "Preguntar al agente" abre un panel de 400 px sin máscara; vacío con 2 preguntas de ejemplo; al pulsar una se crea la conversación, se bloquea el campo ("Esperando la respuesta…" + "Ejecutando") y llega "Promedio de 13,85 °C en Bogota…" con chips `Bogota · 18/11 → 25/11/2026 · temperatura · 7 lecturas · IDs 4…23` y "Run completado · 1 tool · 1,6 s" → Ver tools `✓ calcular_estadistica Bogota · temperature · avg · 18/11–25/11 → 13,8 (n = 7)`; Bogotá del 1 al 5 de octubre → "Se abstuvo · sin datos", 0 lecturas e "histórico desde"; "¿Cuál fue el promedio?" en conversación nueva → "Necesita aclaración", "No se llamó ninguna herramienta" y botones de ciudades (al pulsar uno se envía). Al recargar, el selector restaura la última conversación; "Nueva" crea una y queda deshabilitado mientras esté vacía. Errores del LLM simulados interceptando el POST: 504 → bloque rojo con Reintentar y "ref. run_7c21"; 503 `llm_no_configurado` → explica que falta la clave, sin Reintentar. Móvil 375 px: `FloatButton`, panel a ancho completo, el botón se oculta con el panel abierto y vuelve al cerrar, sin scroll horizontal. Prettier, eslint y build limpios.
Arreglo de la hora (backend), con el LLM real y `timezone=America/Bogota`: "cual fue el clima de bogota de las ultimas 3 horas" → 5 registros con temperatura, humedad y viento, `succeeded` con 4 tools (antes: abstención falsa y `max_iteraciones`); "¿qué hora es?" → "Son las 08:25 … (hora local en America/Bogota)"; "temperatura promedio de bogota hoy desde las 7 am" → 5 registros de 7:00 a 8:15 hora local. 59 tests (3 nuevos: zona inválida → 400, la zona llega al prompt, el prompt lleva la hora UTC y la local), ruff limpio.
```bash
docker compose up -d --build backend
docker compose exec backend python manage.py test agent
docker compose exec frontend npm run lint
curl -s -X POST localhost:8000/api/agent/conversations/1/messages/ -H "Content-Type: application/json" -d "{\"content\":\"Hola\",\"timezone\":\"Marte/Olympus\"}"   # 400 (usa el id de una conversación existente)
```
Abrir <http://localhost:5173> → "Preguntar al agente" (o el botón flotante en móvil). Preguntas de la demo: "¿Cuál fue la temperatura promedio en Bogota en los últimos 7 días?", "Temperatura promedio en Cali entre el 1 y el 5 de octubre de 2026" (abstención), "¿Cuál fue el promedio?" en una conversación nueva (aclaración), "¿qué hora es?" (responde en hora local). Sin `LLM_API_KEY`: el chat muestra el aviso de agente no configurado y el dashboard sigue normal.

**Fase 8** · verificada el 2026-11-25. Eval repetido con el prompt nuevo y `tenacity` instalado: **6/6 = 100 % (1 omitido: `max_viento_medellin`)**, en `backend/agent/evals/resultados.json` y en el README. Desde cero, con un clon limpio sin `.env` (`docker compose -p wd-fresh up --build -d --wait`): los 4 servicios healthy, migraciones aplicadas, `/api/health/` ok, `dashboard-data` de Cali y Medellín con `weather_unavailable` y `reference` por ciudad (el mismo código en el log), agente 503 `llm_no_configurado` con `run_reference`, frontend 200 y 59 tests en verde dentro del clon. En el stack normal: 59 tests, ruff y eslint limpios; ninguna clave en el diff.
```bash
git clone . /tmp/wd-fresh && cd /tmp/wd-fresh          # sin .env
docker compose stop                                     # en el repo, para liberar puertos
docker compose -p wd-fresh up --build -d --wait
curl "localhost:8000/api/dashboard-data/?cities=Cali,Medellin"
docker compose -p wd-fresh down -v
```

**Deploy en Render** · verificado el 2026-11-25 (la URL y las credenciales se entregan por privado, no van al repo). Blueprint creado: `weather-dashboard` (Docker, Deployed), `weather-db` (PostgreSQL 18) y `weather-cache` (Valkey 8), todos Free en Virginia. Desde fuera sin credenciales: `/api/health/` 200 en 0,3 s, página y API 401 con `WWW-Authenticate: Basic`, contraseña falsa 401, WebSocket 403, `http://` → 301 a `https://`. En el navegador con credenciales (comprobado por el usuario): Bogotá y Medellín como "API · primera consulta", pastilla **"En vivo"** (el WebSocket reutiliza la autenticación básica), agente con aclaración (botones de ciudades) y abstención en Cali con evidencia.
```bash
curl https://<url>/api/health/                         # 200, abierto
curl -i https://<url>/                                 # 401 + WWW-Authenticate
curl -u usuario:clave https://<url>/api/weather/?cities=Bogota
```

**Puerto de Postgres en el host** · 2026-11-25. Compose publica la BD en `localhost:5434` (antes 5432) porque un Postgres instalado en Windows ocupaba el 5432 y DBeaver se conectaba a él ("password authentication failed for user weather"). Dentro de Docker nada cambia: el backend sigue en `db:5432` (`POSTGRES_PORT=5432`). Verificado con `psql -h host.docker.internal -p 5434 -U weather` (30 lecturas) y `/api/health/` ok.

**Serie temporal con ECharts** · 2026-11-25. `TrendChart` pasa de Recharts a ECharts 6.1.0 (solo módulos de `echarts/core`): los tramos de más de 2 h sin lecturas (o 1/12 de la ventana) se comprimen con `xAxis.breaks` y se expanden con clic; zoom (Ctrl + rueda, arrastre, barra) solo en escritorio; tooltip con la diferencia A − B; el último punto late si llegó por WebSocket. `breakLabelLayout.moveOverlap: false` porque con `'auto'` una etiqueta de corte salía fuera del eje. Recharts se elimina. Bundle 1.638 → 1.806 kB (502 → 588 kB gzip). Después `CurrentBarsChart` también pasa a ECharts (barras animadas, un grid por métrica) con el hook común `shared/useEChart.js`; bundle final 1.832 kB (596 kB gzip). Verificado con eslint, `vite build` y capturas en Chrome headless a 1280 px.

**Swagger de la API** · 2026-11-25. `drf-spectacular` 0.28.0: Swagger UI en `/api/docs/` y esquema OpenAPI 3 en `/api/schema/` (`config/urls.py`). Cada vista lleva `extend_schema` con tag (clima, agente, salud), parámetros tomados de los serializers de entrada (con `help_text`) y respuestas, incluidos los errores `{detail, code}` (`config/openapi.py`). Las respuestas que no salen de un modelo (`dashboard-data`, respuesta del agente, evidencia y tools del run) se documentan con serializers que solo describen el esquema. `TEMPLATES` se agrega solo para la página de Swagger. Verificado: `manage.py spectacular --validate --fail-on-warn` sin avisos, 69 tests (2 nuevos en `config/tests.py`: el esquema lista las 6 rutas y la página carga), ruff limpio, `/api/docs/` y `/api/schema/` → 200.

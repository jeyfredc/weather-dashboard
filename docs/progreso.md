# Progreso

Memoria entre sesiones de Claude Code. Se actualiza al cerrar cada fase (ver `docs/DESARROLLO.md`).
Breve: estado, no historia.

## Estado de fases

| # | Fase | Estado | Tiempo | Commit |
|---|---|---|---|---|
| 1 | Docker y esqueleto | hecho | _anótalo tú_ | `08fa477`, `48fb031`, `1dec0ea` |
| 2 | Backend del clima | hecho | _anótalo tú_ | `f428fe7`, `d881e1c` |
| 3 | WebSocket | hecho | _anótalo tú_ | `aed70b1` |
| 4 | Frontend dashboard | hecho | _anótalo tú_ | `c21f38c`, `240f2f7` (ajuste al prototipo) |
| 5 | Frontend histórico + tiempo real | hecho | _anótalo tú_ | `eb04c54`, `1c0da23` |
| 6 | Agente backend | hecho · eval 6/6 (1 omitido) | _anótalo tú_ | `6c3662e`, `5cd600f`, `638eed6` |
| 7 | Agente frontend | pendiente | | |
| 8 | Entrega | pendiente | | |

## En curso

_Nada en curso._ (Fase, paso actual, archivos tocados, qué falta.)

## Siguiente paso

Fase 7: `AgentPanel` (contrato de `GET/POST messages` abajo, en Decisiones). Opcional: mañana, con lecturas de un día anterior, repetir `run_agent_eval --pausa 20` para evaluar `max_viento_medellin` (hoy sale omitido).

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
- 2026-11-25 · Contrato para la fase 7: `GET /agent/conversations/` → lista sin paginar (50 más recientes; el título es la primera pregunta). `GET …/messages/` → lista de mensajes; los del asistente con `run: {id, reference, status, model, duration_ms, tool_count, error_code, suggestions, evidence[{ciudad, metrica, desde, hasta, conteo, id_min, id_max, historico_desde}], tool_calls[{name, arguments_summary, result_summary, is_error}]}`. `POST …/messages/ {content}` → 201 `{message, run}`.
- 2026-11-25 · `run_agent_eval` borra la conversación de cada caso al terminar (no ensucia el selector) y guarda `evals/resultados.json` solo al correr todos los casos. El backend no tiene bind mount: copiarlo con `docker compose cp backend:/app/agent/evals/resultados.json backend/agent/evals/`.
- 2026-11-25 · Arreglo transversal: `config/exceptions.py` convertía el `Http404` de `get_object_or_404` en un 500 (no tiene `.detail`); ahora responde 404 `not_found`.
- 2026-11-25 · `litellm==1.110.4` + `pydantic==2.14.4` fijados en `requirements.txt` (están en la lista de la skill).

## Pendientes y deuda conocida

- El botón "Preguntar al agente" (y su `FloatButton` en móvil) aún no está en el dashboard: entra con el `AgentPanel` en la fase 7.

- Bundle del frontend > 500 kB (antd completo); revisar en fase 8 si hace falta code-splitting.
- `TRACKED_CITIES` solo queda en `.env.example` para Celery (opcional); `settings.py` la leerá cuando exista la tarea.
- README › Decisiones y tabla de cache (claves `weather:current:{city}` 600 s y `weather:history:{city}:{hours}` 60 s) se escriben en la fase 8; las decisiones están arriba.
- README: ya documenta el LLM (sección "LLM del agente": modelo usado, cómo obtener la clave, cómo cambiar de proveedor, errores, reintentos, eval y límites de la capa gratuita). En la fase 8 falta integrarlo con el resto: diseño del agente (tools, validación, evidencia, abstención, persistencia de runs), Decisiones, Limitaciones y tabla de cache.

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


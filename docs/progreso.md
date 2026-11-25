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
| 5 | Frontend histórico + tiempo real | pendiente | | |
| 6 | Agente backend | pendiente | | |
| 7 | Agente frontend | pendiente | | |
| 8 | Entrega | pendiente | | |

## En curso

_Nada en curso._ (Fase, paso actual, archivos tocados, qué falta.)

## Siguiente paso

Fase 5: tabla del histórico (`HistoryToolbar`, `HistoryTable`, `ExportCsvButton`), `useWeatherSocket` + `useLiveStore` + `ConnectionStatus`, Tag "Nuevo" en `CityCard` y punto resaltado en `TrendChart`. Al store hay que sumarle `cityFilter`, `dateRange`, `page` y `pageSize`, y reiniciarlos dentro de `setCity`/`swapCities`.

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

## Pendientes y deuda conocida

- El botón "Preguntar al agente" (y su `FloatButton` en móvil) aún no está en el dashboard: entra con el `AgentPanel` en la fase 7.

- Bundle del frontend > 500 kB (antd completo); revisar en fase 8 si hace falta code-splitting.
- `TRACKED_CITIES` solo queda en `.env.example` para Celery (opcional); `settings.py` la leerá cuando exista la tarea.
- README › Decisiones y tabla de cache (claves `weather:current:{city}` 600 s y `weather:history:{city}:{hours}` 60 s) se escriben en la fase 8; las decisiones están arriba.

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

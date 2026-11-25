# Progreso

Memoria entre sesiones de Claude Code. Se actualiza al cerrar cada fase (ver `docs/DESARROLLO.md`).
Breve: estado, no historia.

## Estado de fases

| # | Fase | Estado | Tiempo | Commit |
|---|---|---|---|---|
| 1 | Docker y esqueleto | hecho | _anótalo tú_ | `08fa477`, `48fb031`, `1dec0ea` |
| 2 | Backend del clima | hecho | _anótalo tú_ | `f428fe7`, `d881e1c` |
| 3 | WebSocket | pendiente | | |
| 4 | Frontend dashboard | pendiente | | |
| 5 | Frontend histórico + tiempo real | pendiente | | |
| 6 | Agente backend | pendiente | | |
| 7 | Agente frontend | pendiente | | |
| 8 | Entrega | pendiente | | |

## En curso

_Nada en curso._ (Fase, paso actual, archivos tocados, qué falta.)

## Siguiente paso

Fase 3: Channels, `WeatherConsumer` en `/ws/weather/` con `AllowedHostsOriginValidator`, `broadcast_weather_created` llamado con `transaction.on_commit` desde `record_weather` solo cuando la fila es nueva, y su test (HU-06).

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

## Pendientes y deuda conocida

- Bundle del frontend > 500 kB (antd completo); revisar en fase 8 si hace falta code-splitting.
- `TRACKED_CITIES` solo queda en `.env.example` para Celery (opcional); `settings.py` la leerá cuando exista la tarea.
- La fase 3 debe agregar el test 9 de la skill (`record_weather` emite el evento solo si la fila es nueva).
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

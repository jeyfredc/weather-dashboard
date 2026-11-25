# Progreso

Memoria entre sesiones de Claude Code. Se actualiza al cerrar cada fase (ver `docs/DESARROLLO.md`).
Breve: estado, no historia.

## Estado de fases

| # | Fase | Estado | Tiempo | Commit |
|---|---|---|---|---|
| 1 | Docker y esqueleto | hecho (sin commit) | _anótalo tú_ | |
| 2 | Backend del clima | pendiente | | |
| 3 | WebSocket | pendiente | | |
| 4 | Frontend dashboard | pendiente | | |
| 5 | Frontend histórico + tiempo real | pendiente | | |
| 6 | Agente backend | pendiente | | |
| 7 | Agente frontend | pendiente | | |
| 8 | Entrega | pendiente | | |

## En curso

_Nada en curso._ (Fase, paso actual, archivos tocados, qué falta.)

## Siguiente paso

Commit de la fase 1; luego fase 2: backend del clima.

## Decisiones tomadas durante el desarrollo

- 2026-11-24 · Solo `backend` recibe `env_file: .env`; `db` y `frontend` toman sus variables por interpolación de compose · el contenedor de Vite no debe tener claves en su entorno.
- 2026-11-24 · `entrypoint.sh` aún sin `seed_weather` · el comando llega en fase 2; no se deja una línea que llame a algo inexistente.
- 2026-11-24 · `settings.py` solo lee las variables que ya se usan (Django, Postgres, Redis, CORS) · las de OpenWeather, seed y LLM entran con su fase.
- 2026-11-24 · `HealthView` responde 503 `dependency_unavailable` si falla BD o Redis · el healthcheck de compose necesita un fallo real.
- 2026-11-24 · El `Dockerfile` del backend quita CRLF de `entrypoint.sh` · el repo se trabaja en Windows.

## Pendientes y deuda conocida

- Bundle del frontend > 500 kB (antd completo); revisar en fase 8 si hace falta code-splitting.
- Guías alineadas con el prototipo (2026-11-24): en fase 2 cambiar `.env.example` a `TRACKED_CITIES=Bogota,Medellin` (Cali queda como primera consulta en la demo) y `REST_FRAMEWORK["PAGE_SIZE"]` a 10. Ver `CLAUDE.md §5` y `docs/prototipo-estados.md`.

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

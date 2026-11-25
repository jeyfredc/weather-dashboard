# Weather Dashboard

Compara el clima de dos ciudades (OpenWeather), guarda el histórico en PostgreSQL y emite los
datos nuevos por WebSocket. Bonus: un agente que consulta ese histórico.

## Cómo levantarlo

```bash
cp .env.example .env        # opcional: sin .env ni claves también arranca
docker compose up --build
```

- Frontend: <http://localhost:5173>
- Backend: <http://localhost:8000/api/health/>

Tests: `docker compose exec backend python manage.py test`.

## Variables de entorno

Todas tienen valor por defecto en `backend/config/settings.py` o en `docker-compose.yml`;
`.env.example` es la referencia.

| Variable | Para qué |
|---|---|
| `DJANGO_SECRET_KEY` | Clave de Django; cámbiala fuera de desarrollo |
| `DJANGO_DEBUG` | `1` activa el modo debug |
| `DJANGO_ALLOWED_HOSTS` | Hosts aceptados por Django, separados por comas |
| `CORS_ALLOWED_ORIGINS` | Orígenes del frontend autorizados |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` | Conexión a Postgres |
| `REDIS_URL` | Redis para cache |
| `OPENWEATHER_API_KEY` | Clave de OpenWeather; sin ella se usan los datos guardados |
| `OPENWEATHER_TIMEOUT_SECONDS`, `OPENWEATHER_MAX_RETRIES` | Timeout y reintentos del cliente |
| `WEATHER_CACHE_TTL_SECONDS` | TTL de la lectura actual en Redis |
| `TRACKED_CITIES` | Ciudades que siembra el seed |
| `SEED_DEMO_DATA` | `1` siembra 7 días sintéticos si la BD está vacía |
| `LLM_MODEL`, `LLM_API_KEY`, `LLM_TIMEOUT_SECONDS` | Modelo del agente vía LiteLLM |
| `VITE_API_URL`, `VITE_WS_URL` | URLs públicas que usa el frontend |

> Las variables de OpenWeather, seed y agente se leen a partir de las fases que las implementan.

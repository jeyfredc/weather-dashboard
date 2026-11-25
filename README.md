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
| `TRACKED_CITIES` | Ciudades que refresca Celery (opcional) |
| `LLM_MODEL`, `LLM_API_KEY` | Modelo del agente (sintaxis de LiteLLM) y su clave; ver [LLM del agente](#llm-del-agente) |
| `LLM_TIMEOUT_SECONDS`, `LLM_MAX_RETRIES` | Timeout por llamada al LLM y reintentos ante errores transitorios |
| `VITE_API_URL`, `VITE_WS_URL` | URLs públicas que usa el frontend |

> `TRACKED_CITIES` solo se lee si se activa Celery (opcional).

## LLM del agente

El agente usa **LiteLLM** (SDK) en una única función (`backend/agent/llm.py`). El proveedor
se cambia solo con `.env`, sin tocar código: `LLM_MODEL` con el formato de LiteLLM
(`proveedor/modelo`) y `LLM_API_KEY` con la clave de ese proveedor. Después basta con
`docker compose up -d backend` para recrear el contenedor con la configuración nueva.

**Modelo usado en el desarrollo y el eval:** `gemini/gemini-3.5-flash-lite` (Google AI Studio,
capa gratuita).

```dotenv
LLM_MODEL=gemini/gemini-3.5-flash-lite
LLM_API_KEY=tu-clave
```

Cómo obtener una clave gratis: entra a <https://aistudio.google.com> con una cuenta de Google →
**Get API key** → **Create API key**. No pide tarjeta. La clave va solo en `.env` (está en
`.gitignore`); nunca en una variable `VITE_*` ni en el frontend.

Otros proveedores que funcionan cambiando solo esas dos líneas:

| Proveedor | `LLM_MODEL` | Clave |
|---|---|---|
| Google Gemini (gratis) | `gemini/gemini-3.5-flash-lite` | <https://aistudio.google.com> |
| Groq (gratis) | `groq/openai/gpt-oss-20b` | <https://console.groq.com> |
| OpenAI | `gpt-4o-mini` | <https://platform.openai.com> |
| Anthropic | `anthropic/claude-haiku-5-5` | <https://console.anthropic.com> |

Comportamiento ante fallos (el detalle técnico queda solo en los logs del servidor; la clave y el
texto de la excepción del proveedor nunca se devuelven ni se loguean):

| Caso | Respuesta de `POST /api/agent/conversations/{id}/messages/` |
|---|---|
| Sin `LLM_API_KEY` | 503 `llm_no_configurado` · la pregunta queda guardada |
| Timeout o sin conexión | 504 `llm_timeout` |
| Límite del proveedor | 429 `llm_rate_limit` |
| Otro error del proveedor (p. ej. clave inválida) | 502 `llm_error` |

Antes de llegar a esos errores, LiteLLM reintenta `LLM_MAX_RETRIES` veces (2 por defecto) los
fallos transitorios: 503 por demanda, 429 por minuto y timeouts. Todas las respuestas de error
traen `run_reference` (p. ej. `run_7c21`), que también aparece en el log.

No se fija `temperature`: cada proveedor usa su valor por defecto, porque con los modelos Gemini 3
un valor de 0 degrada el razonamiento.

### Eval set del agente

Siete preguntas en `backend/agent/evals/preguntas.json`: tres con cifras que se contrastan con un
`aggregate` directo sobre la BD, y cuatro de aclaración o abstención (sin ciudad, rango sin datos,
fechas invertidas y pronóstico).

```bash
# Antes: consultar Bogotá y Medellín en el dashboard para que haya lecturas reales.
docker compose exec backend python manage.py run_agent_eval --pausa 20
```

`--pausa` espera entre casos para no chocar con el límite por minuto de las capas gratuitas.
El resultado se guarda dentro del contenedor; para traerlo al repo:
`docker compose cp backend:/app/agent/evals/resultados.json backend/agent/evals/`.

**Último resultado** (2026-11-25, `gemini/gemini-3.5-flash-lite`): **6/6 = 100 %**, con 1 caso
omitido (`max_viento_medellin` pregunta por "ayer" y el histórico empezaba ese mismo día).
Detalle en `backend/agent/evals/resultados.json`.

### Limitaciones de las capas gratuitas

- `gemini-3.5-flash` gratis solo permite 20 peticiones al día y 5 por minuto. Un eval completo
  gasta unas 12, así que se usa `flash-lite`.
- Con alta demanda, Gemini responde 503 de forma intermitente. Los reintentos lo absorben casi
  siempre; si persiste, el chat muestra el error con Reintentar.
- Si se agota la cuota del día, cambia a otro modelo o proveedor de la tabla de arriba.

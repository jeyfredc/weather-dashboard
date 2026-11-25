# Weather Dashboard + Agente — reglas del repositorio

Prueba técnica "Advanced Developer 1". Un dashboard que compara el clima de dos ciudades
(OpenWeather), guarda el histórico en PostgreSQL y, como bonus, un chat con un agente que
consulta ese histórico mediante tools tipadas. Todo arranca con `docker compose up`.

Peso de la evaluación, para decidir en qué invertir tiempo:
arquitectura full stack 40 % · calidad/resiliencia 20 % · Docker 20 % · claridad (README/video) 20 % · agente +25 %.

## 1. Alcance: mínimo, pero completo

Primero que funcione de punta a punta lo que pide el enunciado; después, pulir. No agregues
features que nadie pidió (auth, i18n, temas, roles, microservicios, GraphQL, SSR).

Orden de trabajo:

1. `docker compose up` levanta db, redis, backend y frontend sin pasos manuales (migraciones + healthchecks), incluso sin claves.
2. Modelo `WeatherData` + cliente OpenWeather + cache Redis + resolución por ciudad con fallback a BD.
3. Endpoints `/api/weather/`, `/api/dashboard-data/`, `/api/weather/export/`.
4. WebSocket que emite al insertar `WeatherData`.
5. Dashboard React: dos ciudades libres, tarjetas, gráfico, tabla del histórico paginada, export CSV, aviso de datos nuevos.
6. Tests de API críticos + README.
7. Bonus: agente (LiteLLM + 2 tools) con persistencia, `AgentPanel` compacto en el frontend y eval set.
8. Opcional: Celery beat para refrescar ciudades.

La lista completa de lo que se entrega está en §10.

Si algo del enunciado es ambiguo, elige la opción más simple, déjala anotada en
`README.md › Decisiones` y sigue.

## 2. Estructura del monorepo

```
.
├── backend/                 # Django + DRF + Channels (ASGI)
│   ├── config/              # settings, urls, asgi, celery
│   ├── weather/             # dominio clima: modelos, servicios, API, WebSocket
│   ├── agent/               # bonus: conversaciones, runs, tools, LiteLLM, eval set
│   ├── entrypoint.sh        # migrate → daphne
│   └── requirements.txt
├── frontend/                # React + Vite + Ant Design + Zustand + React Query
│   └── src/
│       ├── app/             # providers, layout, queryClient
│       ├── shared/          # cliente HTTP, formato, store de ciudades comparadas
│       ├── realtime/        # WebSocket
│       └── features/        # dashboard/, history/, agent/
├── docs/guion-video.md
├── docker-compose.yml
├── .env.example
└── README.md
```

Detalle de cada lado en las skills:
- Backend → `.claude/skills/backend-django/SKILL.md` (agente: `agente.md`)
- Frontend → `.claude/skills/frontend-react/SKILL.md` (estado y caché: `estado-y-datos.md`)

## 3. Contrato entre backend y frontend

Es la fuente de verdad para ambos lados. Si cambias algo aquí, cambia los dos.

El usuario compara **cualquier par de ciudades** (p. ej. Cali + Medellín); no hay lista cerrada.
Las ciudades se identifican por posición: **A** (primera) y **B** (segunda).

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/weather/?cities=Cali,Medellin&date_from=&date_to=&page=&page_size=` | Histórico paginado de una o dos ciudades (PageNumberPagination, `page_size` máx. 100) |
| GET | `/api/dashboard-data/?cities=Cali,Medellin&hours=24` | Por ciudad: lectura actual, origen, serie y resumen, en una sola respuesta |
| GET | `/api/weather/export/?cities=Cali,Medellin&date_from=&date_to=` | CSV (`text/csv`, `Content-Disposition: attachment`) |
| GET | `/api/health/` | Healthcheck (BD y Redis) |
| GET/POST | `/api/agent/conversations/` | Listar / crear conversación |
| GET/POST | `/api/agent/conversations/{id}/messages/` | Mensajes (cada respuesta trae su run resumido) / enviar mensaje y ejecutar el agente |
| WS | `/ws/weather/` | Eventos `weather.created` |

`cities` acepta 1 o 2 nombres en histórico y export, y exactamente 2 distintos en `dashboard-data`.

`/api/dashboard-data/` resuelve **cada ciudad por separado**: si una falla, la otra se devuelve
normal. Responde 200 siempre que los parámetros sean válidos; el error va dentro de la ciudad.

```json
{
  "cities": [
    { "slot": "A", "city": "Cali", "status": "ok",
      "source": "cache", "observed_at": "2026-11-24T15:00:00Z",
      "current": { "id": 812, "temperature": 27.4, "humidity": 62, "wind_speed": 2.8, "timestamp": "2026-11-24T15:00:00Z" },
      "summary": { "avg_temperature": 25.9, "min_temperature": 21.3, "max_temperature": 29.8, "count": 24 },
      "series": [ { "timestamp": "...", "temperature": 26.1, "humidity": 64, "wind_speed": 2.5 } ] },
    { "slot": "B", "city": "Medellin", "status": "error",
      "error": { "code": "weather_unavailable", "detail": "No pudimos obtener el clima de Medellin.", "reference": "WX-7F3A2C" } }
  ],
  "generated_at": "2026-11-24T15:02:11Z"
}
```

| `source` | Significado | Qué muestra la UI |
|---|---|---|
| `cache` | Lectura vigente en Redis | Etiqueta "Cache Redis · TTL 10 min" |
| `api` | Recién traída de OpenWeather | Etiqueta "API OpenWeather" |
| `first_fetch` | Primera lectura de una ciudad sin histórico | Etiqueta "API · primera consulta" + aviso "su histórico empieza hoy" + serie de un punto |
| `db_fallback` | OpenWeather falló; última lectura en BD de esa ciudad | Etiqueta "BD · dato de ayer 21:10" (hora de la lectura) + aviso de respaldo con esa hora |

`observed_at` es la hora de la medición (no la de la petición). `reference` es un código corto
que también aparece en el log del servidor, para cruzar el error que vio el usuario con su traza.

Evento WebSocket (único tipo que emite el servidor):

```json
{ "type": "weather.created",
  "data": { "id": 812, "city": "Cali", "temperature": 27.4, "humidity": 62,
            "wind_speed": 2.8, "timestamp": "2026-11-24T15:00:00Z" } }
```

Errores a nivel de petición: siempre `{ "detail": "mensaje legible", "code": "codigo_estable" }` con el
status HTTP correcto (400 validación, 404; agente: 503 LLM no configurado, 504 timeout, 429 rate
limit — tabla completa en `.claude/skills/backend-django/agente.md`).
Fechas en ISO 8601 UTC; unidades métricas (°C, %, m/s).

## 4. Comandos

```bash
cp .env.example .env                      # opcional: sin claves también arranca (ver §10)
docker compose up --build                 # todo el stack
docker compose --profile celery up        # además worker + beat de refresco (opcional)
docker compose exec backend python manage.py test
docker compose exec backend python manage.py makemigrations weather agent
docker compose exec backend python manage.py run_agent_eval            # eval set del agente (necesita LLM configurado)
docker compose exec frontend npm run lint
```

Puertos: frontend `5173`, backend `8000`, postgres `5432`, redis `6379`.

Reglas del `docker-compose.yml`:
- `db` y `redis` con `healthcheck`; `backend` usa `depends_on: condition: service_healthy`.
- El backend arranca con `entrypoint.sh`: `migrate` → `daphne`. No hay datos sembrados: todo dato viene de OpenWeather.
- `backend` y `frontend` también tienen `healthcheck` (`/api/health/` y la raíz de Vite).
- El stack arranca **sin claves**: sin `OPENWEATHER_API_KEY` las ciudades con lecturas guardadas salen como `db_fallback` y las demás como error seguro con `reference`; sin key del LLM el agente responde 503 `llm_no_configurado`. Nada se cae.
- `env_file: .env` con `required: false`, para que arranque aunque no se haya copiado `.env.example`; los valores por defecto viven en `settings.py`.
- Imágenes con versión fija (`postgres:16-alpine`, `redis:7-alpine`, `python:3.12-slim`, `node:20-alpine`).
- Volumen nombrado para los datos de Postgres. Nada de rutas absolutas del equipo de nadie.
- Celery va detrás de `profiles: ["celery"]` para que el stack mínimo no dependa de él.

## 5. Variables de entorno

`.env.example` se versiona **sin valores reales**; `.env` va en `.gitignore`.

```dotenv
# Django
DJANGO_SECRET_KEY=cambia-esto
DJANGO_DEBUG=1
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,backend
CORS_ALLOWED_ORIGINS=http://localhost:5173

# Datos
POSTGRES_DB=weather
POSTGRES_USER=weather
POSTGRES_PASSWORD=cambia-esto
POSTGRES_HOST=db
POSTGRES_PORT=5432
REDIS_URL=redis://redis:6379/0

# OpenWeather
OPENWEATHER_API_KEY=
OPENWEATHER_TIMEOUT_SECONDS=5
OPENWEATHER_MAX_RETRIES=2
WEATHER_CACHE_TTL_SECONDS=600
TRACKED_CITIES=Bogota,Medellin        # ciudades que refresca Celery (opcional); la UI acepta cualquiera

# Agente (bonus)
LLM_MODEL=gpt-4o-mini
LLM_API_KEY=
LLM_TIMEOUT_SECONDS=30

# Frontend (públicas: se incrustan en el bundle)
VITE_API_URL=http://localhost:8000/api
VITE_WS_URL=ws://localhost:8000/ws/weather/
```

- Toda variable nueva se agrega a `.env.example` con un valor de ejemplo inofensivo y una línea en el README.
- El backend lee variables en un único lugar (`config/settings.py`). Las claves externas pueden faltar (el sistema degrada con seguridad); las de infraestructura tienen valor por defecto para compose.
- Las `VITE_*` son públicas. **Jamás** pongas una API key en una variable `VITE_*`.

## 6. Seguridad

- **Validación de entradas** en el borde: serializers DRF para query params y cuerpos; pydantic para los args de tools.
  `city` se normaliza (trim, longitud 1–80, solo letras, espacios, guiones, apóstrofos y puntos); fechas parseadas, `date_from <= date_to`, rango máximo de 31 días.
- Solo ORM de Django. Nada de SQL armado con strings, `eval`, `exec`, `subprocess` ni peticiones a URLs que vengan del usuario o del LLM.
- **Secretos fuera de los logs**: nunca loguear `OPENWEATHER_API_KEY`, `LLM_API_KEY` ni la URL completa de OpenWeather (lleva `appid`). Loguea ciudad, status y latencia.
- El frontend nunca habla directo con OpenWeather ni con el LLM: todo pasa por el backend.
- Los errores que ve el usuario son mensajes legibles (con `reference` cuando aplica); trazas solo en logs del servidor. `DEBUG` apagado fuera de desarrollo.
- CORS restringido a `CORS_ALLOWED_ORIGINS`; el consumer WebSocket valida el `Origin` con `AllowedHostsOriginValidator`.
- La salida de las tools que se persiste se sanea (sin keys, sin trazas) y se trunca; al frontend solo llegan resúmenes.

## 7. Estilo de código: escrito por una persona, para una persona

Esta regla aplica en backend y frontend y se revisa en cada cambio. Quien evalúe debe poder
leer el código y entender qué se implementa sin pelear con él.

**Documentación mínima obligatoria**
- Frontend: **JSDoc en español** en cada función, hook, componente y store exportado: una línea que diga *qué hace*, más `@param`/`@returns` cuando el tipo no sea obvio.
- Backend: **docstring breve en español** en cada función pública, método de servicio, vista, consumer y tool. Una o dos líneas; el *por qué* si no es evidente.
- Los nombres de código (variables, funciones, clases) van en inglés, salvo los nombres de las tools del agente (`consultar_clima`, `calcular_estadistica`), que son parte del contrato con el LLM.

**Cómo escribir**
- Nombres del dominio: `WeatherData`, `resolve_city_weather`, `useDashboardData`, `CityCard`. Nada de `data2`, `handleStuff`, `Manager`, `Helper`, `utils2`.
- Funciones pequeñas que hacen una cosa. Si necesitas un comentario para separar "pasos" dentro de una función, probablemente son funciones distintas.
- Comentarios solo para el *por qué* (una decisión, un límite de la API, un workaround). Nunca para repetir lo que dice la línea.
- Sin sobre-abstracción: nada de `BaseService`, `Repository<T>`, fábricas, registries o capas "por si acaso". Una abstracción entra cuando hay un segundo uso real.
- Sin código ceremonial de IA: nada de `try/except` que solo re-lanza, `console.log` de depuración, banners de comentarios, `# --- Paso 1 ---`, `// Import statements`, docstrings que repiten la firma, ni bloques `if` defensivos para casos que no pueden ocurrir.
- No dejes código muerto, TODOs vagos ni archivos vacíos "para después".
- Formato automático: `ruff format` + `ruff check` en backend, `eslint` + `prettier` en frontend.

Así sí:

```python
def get_cached_current_weather(city: str) -> dict | None:
    """Devuelve el clima actual de la ciudad desde Redis, o None si expiró."""
    return cache.get(current_weather_key(city))
```

Así no:

```python
# Function to get weather from cache
def get_data(c):
    # Try to get the data
    try:
        # Get from cache
        result = cache.get("weather_" + c)  # get result
        return result
    except Exception as e:
        raise e
```

## 8. Definición de terminado

Un cambio está terminado cuando:
- `docker compose up --build` arranca limpio desde cero (sin volumen previo y sin `.env`).
- Los tests del backend pasan y cubren el comportamiento nuevo si es crítico.
- `ruff` y `eslint` no reportan errores.
- Las funciones/componentes exportados tienen su JSDoc o docstring en español.
- El README refleja cualquier variable, comando o decisión nueva.
- No hay secretos en el diff, en logs ni en el bundle del frontend.
- `docs/progreso.md` está actualizado (flujo de trabajo por fases y manejo del contexto en `docs/DESARROLLO.md`).

Al empezar una sesión, lee `docs/progreso.md` antes de proponer nada. Los requisitos funcionales
están en `docs/historias-usuario.md` (HU-01…HU-21) y `docs/user-flow.md`; los textos, estados y
detalles visuales de cada pantalla, en `docs/prototipo-estados.md` (copia en texto del prototipo de
Claude Design). Si contradicen a `CLAUDE.md`, pregunta. Cita la HU en el plan de cada fase.

## 9. Git

- Commits pequeños en español e imperativo: `Agrega cache por ciudad al cliente OpenWeather`.
- Un commit no mezcla backend, frontend y Docker salvo que el cambio lo exija.

## 10. Entregables

Checklist de entrega. Cada punto se verifica a mano antes de dar el proyecto por cerrado.

**Arranque**
- [ ] `docker compose up --build` desde cero: migraciones y healthchecks sin intervención.
- [ ] Arranca sin `OPENWEATHER_API_KEY` ni key del LLM: el dashboard muestra `db_fallback` o errores seguros con `reference`, y el agente un 503 legible.
- [ ] LiteLLM con el modelo tomado de `LLM_MODEL`; cambiar de proveedor solo toca `.env`.

**README.md** (en español), con estas secciones:
1. Cómo levantarlo (3 comandos máximo) y variables de entorno.
2. Arquitectura con diagrama (Mermaid): navegador → React → DRF/Channels → Redis / Postgres / OpenWeather / LLM.
3. Resolución por ciudad: cache → API → BD, y tabla de `source`.
4. Cache: claves y TTL de cada una, y por qué.
5. Diseño del agente: tools, validación, evidencia, abstención, persistencia de runs, resultado del eval set.
6. Decisiones y alternativas descartadas.
7. Limitaciones conocidas (cuota gratuita de OpenWeather, histórico que solo crece con consultas reales, agente sin streaming…).
8. Tiempo invertido, aproximado por bloque.
9. Harness de IA: qué herramientas se usaron (Claude Code, estas skills y rules), para qué y qué se revisó a mano.

**Video** (HU-20): guion de 10–15 min en `docs/guion-video.md`, sin mostrar secretos en pantalla:
arranque con `docker compose up` → Bogotá vs Medellín (primera consulta de ambas) → cambiar a Cali →
Cartagena en fallback → dato nuevo por WebSocket → histórico y CSV → agente: pregunta con evidencia,
caso sin datos (Cali en un rango pasado) y tools usadas → recorrido del código y los tests.
Cómo provocar el fallback de una sola ciudad: `docs/prototipo-estados.md › Datos de la demo`.

**Calidad**
- [ ] Tests de API (`weather/tests/`) y de tools/runner del agente (`agent/tests/`) pasando.
- [ ] Eval set del agente: 5–10 preguntas en `backend/agent/evals/preguntas.json`, con casos de abstención, y `manage.py run_agent_eval` que imprime el score (detalle en `.claude/skills/backend-django/agente.md`). El último resultado va en el README.

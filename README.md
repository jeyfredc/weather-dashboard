# Weather Dashboard

Compara el clima actual de dos ciudades cualesquiera (OpenWeather), guarda cada lectura en
PostgreSQL, la cachea en Redis y avisa de los datos nuevos por WebSocket. El histórico se puede
filtrar, paginar y exportar a CSV. Bonus: un agente de chat que responde preguntas sobre ese
histórico usando solo dos tools tipadas, citando la evidencia y absteniéndose cuando no hay datos.

## 1. Cómo levantarlo

```bash
cp .env.example .env        # opcional: sin .env ni claves también arranca
docker compose up --build
```

- Frontend: <http://localhost:5173>
- Backend: <http://localhost:8000/api/health/>

El backend aplica las migraciones al arrancar (`entrypoint.sh`: `migrate` → `daphne`) y los
cuatro servicios tienen healthcheck. No hay datos sembrados: todo dato viene de OpenWeather.

Sin claves nada se cae: las ciudades que ya tienen lecturas salen como respaldo de BD, las demás
como un error con código de referencia, y el agente responde 503 `llm_no_configurado`. Para datos
reales, pon `OPENWEATHER_API_KEY` en `.env` y recrea el backend con `docker compose up -d backend`.

```bash
docker compose exec backend python manage.py test                 # tests de API y del agente
docker compose exec backend sh -c "ruff check . && ruff format --check ."
docker compose exec frontend npm run lint
docker compose exec backend python manage.py run_agent_eval --pausa 20   # eval del agente (necesita LLM)
```

### Variables de entorno

Todas tienen valor por defecto en `backend/config/settings.py` o en `docker-compose.yml`;
`.env.example` es la referencia. Solo el servicio `backend` recibe `.env`: el contenedor de Vite no
ve ninguna clave.

| Variable | Para qué |
|---|---|
| `DJANGO_SECRET_KEY` | Clave de Django; cámbiala fuera de desarrollo |
| `DJANGO_DEBUG` | `1` activa el modo debug |
| `DJANGO_ALLOWED_HOSTS` | Hosts aceptados por Django, separados por comas; también valida el `Origin` del WebSocket |
| `CORS_ALLOWED_ORIGINS` | Orígenes del frontend autorizados para la API REST |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` | Conexión a Postgres |
| `REDIS_URL` | Redis para cache y para la capa de Channels |
| `OPENWEATHER_API_KEY` | Clave de OpenWeather; sin ella se usan los datos guardados |
| `OPENWEATHER_TIMEOUT_SECONDS`, `OPENWEATHER_MAX_RETRIES` | Timeout y reintentos del cliente |
| `WEATHER_CACHE_TTL_SECONDS` | TTL de la lectura actual en Redis (600 s) |
| `TRACKED_CITIES` | Reservada para el refresco con Celery, que no se implementó (ver Decisiones); hoy no se lee |
| `LLM_MODEL`, `LLM_API_KEY` | Modelo del agente (sintaxis de LiteLLM) y su clave; ver [LLM del agente](#llm-del-agente) |
| `LLM_TIMEOUT_SECONDS`, `LLM_MAX_RETRIES` | Timeout por llamada al LLM y reintentos ante errores transitorios |
| `VITE_API_URL`, `VITE_WS_URL` | URLs públicas que usa el frontend (se incrustan en el bundle: nunca una clave aquí) |
| `BASIC_AUTH_USERNAME`, `BASIC_AUTH_PASSWORD` | Autenticación básica de todo el sitio; vacías (por defecto, en local) = desactivada |

### Deploy en Render

El deploy público usa `render.yaml` (Blueprint) y `Dockerfile.deploy`: **un solo servicio web**
que compila el frontend y lo sirve desde Django con WhiteNoise, más un Postgres y un Key Value
(Redis) gestionados, todos en el plan gratuito. Todo el sitio (página, API y WebSocket) pide
usuario y contraseña con autenticación básica; solo `/api/health/` queda abierto para el
healthcheck de Render.

1. En <https://dashboard.render.com>: **New → Blueprint** y elegir este repositorio, rama `main`.
2. Render pide las variables marcadas `sync: false`: `BASIC_AUTH_USERNAME`, `BASIC_AUTH_PASSWORD`,
   `OPENWEATHER_API_KEY` y `LLM_API_KEY`. Las de la BD y Redis se enlazan solas y
   `DJANGO_SECRET_KEY` se genera.
3. **Deploy Blueprint**. Cada push a `main` vuelve a desplegar.

La URL y las credenciales se entregan por privado, nunca en el repositorio.

## 2. Arquitectura

```mermaid
flowchart LR
    U[Navegador] --> R["React + Vite<br/>Ant Design · Zustand · React Query"]
    R -- "REST /api/*" --> D["Django + DRF<br/>(daphne, ASGI)"]
    R <-- "WS /ws/weather/" --> C[Django Channels]
    D --> RE[(Redis<br/>cache)]
    D --> PG[(PostgreSQL<br/>WeatherData, agente)]
    D -- "clima actual" --> OW[OpenWeather]
    D -- "LiteLLM + tools" --> LLM[Proveedor LLM]
    D -- "weather.created<br/>tras el commit" --> CL[(Redis<br/>channel layer)]
    CL --> C
```

| Pieza | Qué hace |
|---|---|
| `backend/weather/` | Modelo `WeatherData`, cliente OpenWeather, resolución por ciudad, histórico, CSV y consumer WebSocket |
| `backend/agent/` | Conversaciones, runs, tool calls, las dos tools, el runner con LiteLLM y el eval set |
| `backend/config/` | Settings (único lugar que lee variables de entorno), URLs, ASGI y el manejador de errores `{detail, code}` |
| `frontend/src/features/` | `dashboard/` (selector, tarjetas, gráficos), `history/` (tabla, filtros, CSV), `agent/` (chat) |
| `frontend/src/realtime/` | WebSocket con reconexión, pastilla de estado y avisos de datos nuevos |
| `frontend/src/shared/` | Cliente HTTP, formato, tema y el store de las ciudades comparadas |

Endpoints (contrato completo en `CLAUDE.md §3`):

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/dashboard-data/?cities=Cali,Medellin&hours=24` | Por ciudad: lectura actual, origen, serie y resumen |
| GET | `/api/weather/?cities=…&date_from=&date_to=&page=&page_size=` | Histórico paginado de una o dos ciudades |
| GET | `/api/weather/export/?cities=…&date_from=&date_to=` | CSV en streaming |
| GET | `/api/health/` | BD y Redis; 503 si alguno falla |
| GET/POST | `/api/agent/conversations/` | Listar / crear conversación |
| GET/POST | `/api/agent/conversations/{id}/messages/` | Mensajes con su run / preguntar al agente |
| WS | `/ws/weather/` | Evento `weather.created` |

Los errores siempre tienen la forma `{ "detail": "mensaje legible", "code": "codigo_estable" }`.

## 3. Resolución por ciudad

Cada ciudad del par (A y B) se resuelve **por separado** en `resolve_city_weather`: si una falla,
la otra se devuelve normal y `/api/dashboard-data/` responde 200 con el error dentro de la ciudad.

```mermaid
flowchart TD
    A[Ciudad pedida] --> B{"¿Lectura en Redis?"}
    B -- sí --> S1[source = cache]
    B -- no --> C{"¿OpenWeather responde?"}
    C -- sí --> G[Guarda en BD + cachea + emite por WS]
    G --> H{"¿Tenía histórico?"}
    H -- sí --> S2[source = api]
    H -- no --> S3[source = first_fetch]
    C -- no --> F{"¿Hay lecturas en BD?"}
    F -- sí --> S4["source = db_fallback<br/>(la última lectura)"]
    F -- no --> E["status = error<br/>con reference WX-XXXXXX"]
```

| `source` | Significado | Qué muestra la UI |
|---|---|---|
| `cache` | Lectura vigente en Redis | "Cache Redis · TTL 10 min" |
| `api` | Recién traída de OpenWeather | "API OpenWeather" |
| `first_fetch` | Primera lectura de una ciudad sin histórico | "API · primera consulta" + aviso "su histórico empieza hoy" |
| `db_fallback` | OpenWeather falló; última lectura en BD | "BD · dato de …" con la hora de la lectura + aviso de respaldo |

- La lectura se guarda con `get_or_create(city, timestamp)`: consultar dos veces la misma medición
  de OpenWeather no duplica filas ni emite dos eventos.
- El evento WebSocket se emite en `transaction.on_commit`, así el navegador nunca recibe el id de
  una fila que aún no existe. Si Redis falla en ese momento, la lectura ya está guardada y solo se
  loguea el fallo.
- El `reference` del error (`WX-7F3A2C`) aparece también en el log del servidor, para cruzar lo
  que vio el usuario con su traza.
- Con alguna ciudad en `db_fallback`, el frontend vuelve a pedir el dashboard cada minuto hasta
  que OpenWeather responda.

## 4. Cache

| Clave | TTL | Qué guarda | Por qué |
|---|---|---|---|
| `weather:current:{ciudad}` | 600 s (`WEATHER_CACHE_TTL_SECONDS`) | Lectura actual de la ciudad | OpenWeather actualiza cada ~10 min: pedir antes da el mismo dato y gasta cuota de la capa gratuita |
| `weather:history:{ciudad}:{horas}` | 60 s | Resumen y serie de la ventana del gráfico | Es una agregación sobre BD que se repite en cada carga del dashboard; se borra al guardar una lectura nueva de esa ciudad, así que el TTL solo acota el caso raro |

- La ciudad va en minúsculas en la clave: "cali" y "Cali" comparten cache.
- La invalidación borra las 168 claves posibles de la ciudad (`delete_many`) en vez de buscar por
  patrón: funciona igual en Redis y en la cache en memoria de los tests, y evita un `SCAN`.
- Redis también es la capa de Channels (canal `weather`), que no es cache.
- En el frontend, React Query marca los datos como frescos 30 s: el backend ya cachea y así no se
  repite la petición al cambiar de pestaña.

## 5. Diseño del agente

El usuario pregunta en lenguaje natural ("¿Cuál fue la temperatura promedio en Bogotá en los
últimos 7 días?") y el agente responde **solo** con lo que devuelven dos tools sobre el histórico
guardado. Nunca consulta OpenWeather, nunca ejecuta SQL ni URLs y no hace pronósticos.

### Tools

| Tool | Argumentos | Devuelve |
|---|---|---|
| `consultar_clima` | `ciudad?`, `desde?`, `hasta?`, `modo` (`agregado` \| `filas`), `limite` (1–50) | Conteo y promedios por ciudad, o las lecturas más recientes |
| `calcular_estadistica` | `ciudad`, `metrica` (`temperature` \| `humidity` \| `wind_speed`), `operaciones` (`avg`, `min`, `max`), `desde?`, `hasta?` | Los valores calculados **en la BD** con `aggregate` del ORM |

El prompt obliga a que toda cifra salga de `calcular_estadistica`: el modelo no hace cuentas.

### Validación

Los argumentos que manda el LLM se validan con **pydantic** (`agent/schemas.py`) antes de tocar
la BD:

- `extra="forbid"`: un argumento inventado es un error, no se ignora.
- La ciudad pasa por la misma normalización que la API (letras, espacios, guiones, apóstrofos y
  puntos; 1–80 caracteres) y se busca sin mirar tildes ni mayúsculas ("Bogotá" encuentra "Bogota").
- Fechas ISO 8601; sin zona se leen como UTC; `hasta` con fecha sola incluye el día entero;
  `desde > hasta` se rechaza.
- `consultar_clima` exige ciudad o un rango completo: no se puede leer todo el histórico sin filtro.

Un argumento inválido no lanza excepción: vuelve al LLM como `{"ok": false, "error":
"argumentos_invalidos", "detalle": "…"}` y el prompt le pide explicar el problema en lugar de
reintentar adivinando. Un fallo inesperado de una tool vuelve como `error_interno` (la traza solo
va al log).

### Evidencia

Cada salida con datos trae la evidencia que se muestra como chips en el chat:

```json
{ "ciudad": "Bogota", "filtros": { "desde": "2026-11-18T00:00:00Z", "hasta": "2026-11-25T23:59:59Z" },
  "conteo": 7, "ids": [23, 19, 4], "id_min": 4, "id_max": 23,
  "rango_real": { "primero": "2026-11-24T22:10:00Z", "ultimo": "2026-11-25T13:00:00Z" } }
```

La respuesta cita ciudad, período y cantidad de registros ("Promedio de 13,85 °C en Bogotá, 7
registros del 18 al 25 de nov.").

### Abstención

| Caso | Qué hace | Estado del run |
|---|---|---|
| No hay filas en el rango | La tool devuelve `aviso: "sin_datos"` e `historico_desde`; el agente lo dice y no estima | `abstained` |
| Falta la ciudad o la métrica | Pregunta antes de llamar tools; la UI ofrece las ciudades con datos como respuestas rápidas | `needs_clarification` |
| Pronóstico o algo fuera del histórico | Explica que solo tiene lecturas pasadas, sin llamar tools | `needs_clarification` |
| Argumentos inválidos | Explica la corrección (p. ej. fechas al revés) | `failed` · `argumentos_invalidos` |

### Hora local

El frontend manda la zona del navegador (`timezone`, p. ej. `America/Bogota`) con cada pregunta.
El prompt lleva la hora actual en UTC y en esa zona: el usuario dice "hoy" o "desde las 7" en su
hora, el agente lo convierte a UTC para las tools y responde en hora local. Sin la hora en el
prompt, el modelo la inventaba al resolver "las últimas 3 horas".

### Persistencia de runs

| Modelo | Qué guarda |
|---|---|
| `Conversation` | El hilo; su título es la primera pregunta |
| `Message` | Pregunta del usuario o respuesta del asistente, enlazada a su run |
| `AgentRun` | `reference` (`run_7c21`), modelo usado, estado, `error_code`, tokens, inicio y fin, sugerencias |
| `ToolCall` | Nombre, argumentos validados (o crudos si no pasaron), salida **saneada y truncada**, si fue error y duración |

- El run nace como `failed` y se actualiza al terminar: si el proceso muere a mitad, nunca queda
  como exitoso.
- La salida que se guarda pasa por una lista blanca de claves y se trunca (textos a 500
  caracteres, 20 ids). Al frontend solo llegan resúmenes de cada tool call.
- El bucle tiene un máximo de 6 iteraciones (pregunta → tools → respuesta).
- Errores del LLM: no se crea mensaje del asistente; la pregunta queda guardada y la API responde
  con el `run_reference` (tabla en [LLM del agente](#llm-del-agente)).

### Eval set

Siete preguntas en `backend/agent/evals/preguntas.json`: tres con cifras que se contrastan con un
`aggregate` directo sobre la BD en el momento de correrlo (no hay datos fijos), y cuatro de
aclaración o abstención (sin ciudad, rango sin datos, fechas invertidas y pronóstico).

```bash
# Antes: consultar Bogotá y Medellín en el dashboard para que haya lecturas reales.
docker compose exec backend python manage.py run_agent_eval --pausa 20
docker compose exec backend python manage.py run_agent_eval --case avg_temp_bogota   # un solo caso
```

`--pausa` espera entre casos para no chocar con el límite por minuto de las capas gratuitas.
Un caso numérico se marca **omitido** (no fallido) si la BD no tiene lecturas en ese rango. El
resultado se guarda dentro del contenedor; para traerlo al repo:
`docker compose cp backend:/app/agent/evals/resultados.json backend/agent/evals/`.

**Último resultado** (2026-11-25, `gemini/gemini-3.5-flash-lite`): **6/6 = 100 %**, con 1 caso
omitido (`max_viento_medellin` pregunta por "ayer" y las primeras lecturas guardadas ya son del
25/11 en UTC).
Detalle en `backend/agent/evals/resultados.json`.

### LLM del agente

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

## 6. Decisiones y alternativas descartadas

**Datos y backend**

- **Sin seed ni datos sintéticos.** Todo dato viene de OpenWeather; el histórico crece con cada
  consulta real. El eval del agente compara contra la BD en el momento de correrlo en lugar de
  contra cifras fijas.
- **La fila se guarda con el nombre pedido y normalizado**, no con el `name` que devuelve
  OpenWeather. Si se guardara "Medellín", una consulta por "Medellin" no encontraría su histórico.
- **Fechas del histórico y del export como días UTC inclusivos** (`YYYY-MM-DD`), máximo 31 días.
  El export exige rango; desde la UI, sin rango elegido se exportan los últimos 31 días.
- **Mensajes de validación en español** (`USE_I18N=True`) con `code: invalid_params`.
- **`/api/health/` responde 503** si falla la BD o Redis: el healthcheck de compose necesita un
  fallo real para marcar el servicio como no sano.
- **Celery no se implementó.** Era opcional; sin él, el stack mínimo es más simple y el histórico
  crece con las consultas del dashboard. Por eso `TRACKED_CITIES` no se lee.

**Frontend**

- **Sugerencias fijas en el selector** (Bogotá, Medellín, Cali, Cartagena, Barranquilla,
  Bucaramanga) más cualquier ciudad escrita que sea válida. No hay endpoint de "ciudades
  consultadas" porque el enunciado no lo pide.
- **El front normaliza la ciudad igual que el backend**, para deshabilitar en un selector la
  ciudad ya elegida en el otro.
- **Barras de la comparación actual con `div`** en lugar de Recharts: son dos valores por métrica
  y así coincide con el prototipo. La serie de 24 h sí usa Recharts.
- **WebSocket con reconexión exponencial** (`min(30 s, 1 s·2^n)` + azar) y, tras 5 fallos, un
  botón "Reconectar" en vez de reintentar para siempre.

**Agente**

- **LiteLLM como SDK, no como proxy**: una sola función llama al modelo; cambiar de proveedor es
  cambiar `.env`. Un proxy sería otro servicio más en compose sin beneficio aquí.
- **Dos tools tipadas en lugar de text-to-SQL**: el LLM nunca escribe consultas, solo rellena
  argumentos validados, y cada cifra trae su evidencia.
- **Vista síncrona, sin streaming ni cola**: la respuesta llega en 1–5 s y una cola (Celery) o un
  WebSocket del chat añadían piezas sin cambiar lo que se evalúa.
- **Error de cualquier tool deja el run en `failed`** aunque el LLM se corrija después: el run
  refleja lo que pasó, no solo cómo terminó.
- **Reintentar tras un error del LLM reenvía la pregunta** (queda duplicada en el historial); se
  prefirió eso a reescribir mensajes ya guardados.
- **Modelo de desarrollo `gemini-3.5-flash-lite`**: se descartaron `gemini-flash-latest` (503 por
  demanda constantes), `gemini-2.5-flash-lite` (no disponible para cuentas nuevas) y
  `gemini-3.5-flash` (20 peticiones al día en la capa gratuita).

**Deploy**

- **Render en lugar de Heroku**: Heroku ya no tiene plan gratuito (este stack costaría unos
  13 USD al mes); Render da servicio Docker con WebSocket, Postgres y Redis gratis, y el
  `render.yaml` deja la infraestructura versionada.
- **Un solo servicio con el frontend dentro de Django** (WhiteNoise, añadido a las dependencias
  por esto): con un único origen el navegador pide las credenciales una vez y las reenvía a la
  API y al WebSocket. Con frontend y backend separados habría que mandar credenciales entre
  dominios con CORS, y el sitio estático de Render no admite autenticación básica.
- **Autenticación básica como middleware ASGI** (`config/basic_auth.py`) y no como middleware de
  Django, porque este no ve las conexiones WebSocket. Compara en tiempo constante y se apaga si
  `BASIC_AUTH_PASSWORD` está vacía, así el desarrollo local no cambia.

## 7. Limitaciones conocidas

- **Cuota gratuita de OpenWeather** (60 llamadas/min): la cache de 10 min la protege, pero muchas
  ciudades distintas seguidas pueden agotarla; entonces se ve el respaldo de BD.
- **El histórico solo crece con consultas reales.** Una ciudad nueva empieza con un punto y el
  gráfico de 24 h se llena con el uso. Sin Celery no hay refresco en segundo plano.
- **Días en UTC.** Los filtros, el CSV y los chips de evidencia usan días UTC; de noche en Colombia
  (desde las 19:00) una lectura cae en el día UTC siguiente. El texto del agente sí responde en hora
  local.
- **Agente sin streaming**: mientras responde solo se ve "Consultando el histórico…", no el
  progreso por tool.
- **Capa gratuita del LLM**: `gemini-3.5-flash` gratis solo permite 20 peticiones al día y 5 por
  minuto (un eval completo gasta unas 12; por eso se usa `flash-lite`). Con alta demanda Gemini
  responde 503 intermitentes; los reintentos los absorben casi siempre y, si persisten, el chat
  muestra el error con Reintentar.
- **Un error de tool no trae la corrección en un botón**: la propone el texto del LLM.
- **Sin cuentas de usuario**: el deploy tiene una sola credencial básica compartida y las
  conversaciones del agente son globales.
- **Plan gratuito de Render**: el servicio se duerme tras 15 min sin tráfico y la primera visita
  tarda alrededor de 1 min en despertarlo; el Postgres gratuito caduca a los 30 días; el Key Value
  gratuito no persiste (da igual: solo guarda cache y mensajes de Channels).
- **Bundle del frontend > 500 kB** (Ant Design completo); no se hizo code-splitting.

## 8. Harness de IA

El proyecto se desarrolló con **Claude Code** dentro de un harness versionado en el repo:

| Pieza | Para qué |
|---|---|
| `CLAUDE.md` | Reglas globales: alcance, contrato backend ↔ frontend, seguridad, estilo de código y entregables |
| `.claude/skills/backend-django/` | Cómo construir el backend y el agente (`agente.md`: tools, runner, eval) |
| `.claude/skills/frontend-react/` | Cómo construir el frontend (estado, caché, componentes) |
| `docs/historias-usuario.md`, `docs/user-flow.md` | Requisitos (HU-01…HU-21) y flujo de usuario |
| `docs/prototipo-estados.md` | Textos y estados de cada pantalla, copiados del prototipo hecho en Claude Design |
| `docs/progreso.md` | Memoria entre sesiones: estado de cada fase, decisiones y cómo verificar |

Se trabajó en 8 fases. Cada una empezó con un plan citando las HUs, terminó con tests, lint y una
verificación contra el stack real (capturas headless del navegador para el frontend), y cerró
actualizando `docs/progreso.md` antes de un `/clear`.

Revisado a mano en cada fase: el diff completo, que los nombres coincidieran con el contrato, que no
hubiera claves en el diff ni en los logs, las pantallas contra el prototipo y las respuestas del
agente con el LLM real. Varias decisiones salieron de esa revisión: quitar el seed sintético,
ajustar el dashboard al prototipo, dar al agente la hora y la zona del usuario, y subir el máximo
de iteraciones.

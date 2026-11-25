---
name: backend-django
description: Guía para implementar o modificar el backend del Weather Dashboard (Django + DRF + PostgreSQL + Redis + Django Channels, Celery opcional) y el agente con LiteLLM. Úsala siempre que vayas a tocar algo dentro de backend/ — modelos, migraciones, cliente OpenWeather, cache, endpoints, export CSV, WebSocket, tests, Celery o las tools del agente.
---

# Backend Django — Weather Dashboard

Lee primero `CLAUDE.md` (contrato de API, variables de entorno, seguridad y estilo). Esta skill
dice *cómo* construir el backend; si algo choca con `CLAUDE.md`, gana `CLAUDE.md`.

Para la parte B (agente) lee además [agente.md](agente.md).

## Stack y versiones

Python 3.12 · Django 5.x · djangorestframework · psycopg[binary] · django-redis · channels +
channels-redis · daphne · requests · django-cors-headers · pydantic 2 · litellm · (opcional)
celery. Fija versiones en `requirements.txt`. No agregues librerías fuera de esta lista sin
dejar el motivo en `README.md › Decisiones`.

## Estructura

```
backend/
├── config/
│   ├── settings.py        # lee .env; CACHES, CHANNEL_LAYERS, REST_FRAMEWORK, LOGGING
│   ├── urls.py            # /api/ → weather.urls, agent.urls
│   ├── asgi.py            # ProtocolTypeRouter: http + websocket (/ws/weather/)
│   └── celery.py          # solo si se usa el perfil celery
├── weather/
│   ├── models.py          # WeatherData
│   ├── cities.py          # normalize_city() y validación del nombre
│   ├── openweather.py     # cliente HTTP: timeouts, reintentos, mapeo de la respuesta
│   ├── services.py        # resolve_city_weather(), record_weather(), build_dashboard_data()
│   ├── selectors.py       # consultas de lectura sobre WeatherData (filtros, agregados, series)
│   ├── serializers.py     # entrada (query params) y salida
│   ├── views.py           # vistas DRF delgadas (+ HealthView)
│   ├── consumers.py       # WeatherConsumer (solo emite)
│   ├── realtime.py        # broadcast_weather_created()
│   ├── tasks.py           # refresh_tracked_cities (Celery, opcional)
│   ├── management/commands/seed_weather.py
│   ├── urls.py
│   └── tests/
├── agent/                 # ver agente.md
└── entrypoint.sh          # migrate → seed_weather --if-empty → daphne
```

Reglas de capas:
- **Vistas**: validan con un serializer, llaman a un servicio o selector, serializan la salida. Sin lógica de negocio ni consultas ORM complejas.
- **Servicios** (`services.py`): orquestan — cache, proveedor externo, guardado, broadcast. Funciones, no clases.
- **Selectores** (`selectors.py`): lecturas puras de BD. Los reutilizan las vistas *y* las tools del agente.
- **Cliente** (`openweather.py`): solo habla HTTP con OpenWeather y devuelve un dict ya mapeado al dominio. No sabe de cache ni de BD.

## Modelo `WeatherData`

```python
class WeatherData(models.Model):
    """Lectura de clima de una ciudad en un instante dado."""

    city = models.CharField(max_length=80)
    temperature = models.FloatField(help_text="°C")
    humidity = models.PositiveSmallIntegerField(help_text="%")
    wind_speed = models.FloatField(help_text="m/s")
    timestamp = models.DateTimeField(help_text="Momento de la medición según OpenWeather (UTC)")

    class Meta:
        ordering = ["-timestamp"]
        indexes = [models.Index(fields=["city", "-timestamp"], name="weather_city_ts_idx")]
        constraints = [
            models.UniqueConstraint(fields=["city", "timestamp"], name="weather_unique_city_ts"),
        ]
```

- `id` es el autoincremental de Django.
- `city` se guarda **normalizada** con `normalize_city()`: trim, espacios colapsados y `title()`, conservando tildes (`"  san   josé " → "San José"`). Usa la misma función en filtros, claves de cache y tools del agente. Para guardar, prefiere el `name` que devuelve OpenWeather, también normalizado.
- El índice compuesto `(city, -timestamp)` cubre "filtrar por ciudad y ordenar/filtrar por fecha", que es la consulta del histórico, del dashboard y del agente.
- La restricción única evita duplicar la misma medición cuando OpenWeather devuelve el mismo `dt` dos veces; guarda con `get_or_create(city=..., timestamp=..., defaults=...)` y emite el evento solo si `created`.

## Cache Redis (obligatorio)

Backend `django_redis.cache.RedisCache` con `REDIS_URL`. Claves y TTL:

| Clave | Contenido | TTL | Por qué |
|---|---|---|---|
| `weather:current:{city}` | Última lectura de OpenWeather mapeada | `WEATHER_CACHE_TTL_SECONDS` (600 s) | OpenWeather actualiza cada ~10 min; evita gastar cuota de la API gratuita |
| `weather:history:{city}:{hours}` | `summary` + `series` de una ciudad | 60 s | Agregado y serie se piden en cada carga y solo cambian al insertar |

- La clave usa la ciudad normalizada en minúsculas. Constrúyelas en una sola función por tipo (`current_weather_key(city)`, `city_history_key(city, hours)`), no con f-strings repartidas.
- **No se cachea la respuesta completa de `/dashboard-data/`**: el `source` de cada ciudad debe reflejar cómo se resolvió en *esta* petición, y el par de ciudades es libre (la combinatoria haría inútil esa cache).
- Al insertar una `WeatherData` nueva, borra `weather:history:{city}:*` de esa ciudad (`cache.delete_pattern`).
- Documenta el TTL en el README (tabla de arriba) — es un punto que se evalúa.
- Si Redis no responde, el endpoint sigue funcionando sin cache (`DJANGO_REDIS_IGNORE_EXCEPTIONS = True`) y se loguea un warning.

## Cliente OpenWeather y fallback

Endpoint: `https://api.openweathermap.org/data/2.5/weather?q={city}&units=metric&appid=...`.

- `requests.Session` con `HTTPAdapter(max_retries=Retry(total=OPENWEATHER_MAX_RETRIES, backoff_factor=0.5, status_forcelist=[429, 500, 502, 503, 504], allowed_methods=["GET"]))`.
- `timeout=(3, OPENWEATHER_TIMEOUT_SECONDS)` en cada llamada. Nunca sin timeout.
- 404 de OpenWeather → `CityNotFound` (la vista responde 404 `code: "city_not_found"`). No se reintenta.
- Timeout, conexión, 5xx o 429 tras reintentos → `WeatherProviderError`.
- Mapea solo lo que usamos: `main.temp`, `main.humidity`, `wind.speed`, `dt` (→ `datetime` UTC), `name`.
- Sin `OPENWEATHER_API_KEY` el cliente lanza `WeatherProviderError` sin hacer la petición (y lo avisa una vez en el log al arrancar). Así el stack funciona sin claves.

### Resolución por ciudad

`resolve_city_weather(city)` en `services.py` resuelve **una** ciudad y devuelve
`CityWeather(reading, source)`. `build_dashboard_data` la llama para A y para B por separado:
el fallo de una no afecta a la otra.

1. Lectura vigente en Redis → `source="cache"`.
2. Si no: OpenWeather (timeout + reintento). Antes de guardar, mira si la ciudad ya tenía filas:
   `record_weather()` guarda en BD, emite el evento WS y escribe en cache → `source="api"`,
   o `source="first_fetch"` si era su primera fila.
3. `WeatherProviderError` → última fila en BD **de esa ciudad** → `source="db_fallback"`,
   `logger.warning("OpenWeather no disponible para %s; usando lectura id=%s de %s", city, row.id, row.timestamp)`.
4. Sin filas en BD, o `CityNotFound` → la ciudad sale con `status="error"`, `code` (`weather_unavailable` o `city_not_found`)
   y un `reference` corto (`"WX-" + secrets.token_hex(3).upper()`) que se escribe en el mismo `logger.error`.

```python
def resolve_city_weather(city: str) -> CityWeather:
    """Resuelve el clima actual de una ciudad: cache, luego OpenWeather y, si falla, la última lectura guardada."""
    cached = get_cached_current_weather(city)
    if cached:
        return CityWeather(cached, Source.CACHE)
    try:
        payload = openweather.fetch_current(city)
    except WeatherProviderError:
        return CityWeather(latest_reading_or_raise(city), Source.DB_FALLBACK)
    is_first = not WeatherData.objects.filter(city=city).exists()
    reading = record_weather(payload)
    return CityWeather(reading, Source.FIRST_FETCH if is_first else Source.API)
```

`first_fetch`: el `summary` tendrá `count: 1` y la `series` un solo punto; es correcto, no lo rellenes.

Logs: logger `weather` con formato que incluya nivel y nombre. Registra ciudad, status, latencia
y número de intento. **Nunca** la URL completa ni `appid`.

## WebSocket (Django Channels)

- `CHANNEL_LAYERS` con `channels_redis.core.RedisChannelLayer` sobre el mismo Redis.
- `asgi.py`: `AllowedHostsOriginValidator(URLRouter([path("ws/weather/", WeatherConsumer.as_asgi())]))`.
- `WeatherConsumer(AsyncJsonWebsocketConsumer)`: al conectar se une al grupo `weather_updates`; no acepta mensajes del cliente (ignóralos). Handler `weather_created(self, event)` reenvía `{"type": "weather.created", "data": ...}`.
- Emisión en `realtime.broadcast_weather_created(weather)` usando `async_to_sync(channel_layer.group_send)`.
- Se llama desde `record_weather()` dentro de `transaction.on_commit(...)`, así el cliente nunca recibe un id que todavía no existe. **No uses signals** `post_save`: esconden el flujo y disparan también en fixtures y tests.

## Endpoints

Todos bajo `/api/`, `PageNumberPagination` con `page_size=20`, `max_page_size=100`.

**`GET /api/weather/`** — `ListAPIView`. Filtros validados por `WeatherQuerySerializer`: `cities` (1 o 2 nombres, normalizados), `date_from`, `date_to`. `filter(city__in=cities)` sobre el índice, ordenado por `-timestamp`. Sin llamadas a OpenWeather.

**`GET /api/dashboard-data/?cities=A,B&hours=24`** — exactamente 2 ciudades distintas (tras normalizar); `hours` entre 1 y 168. La forma de la respuesta y la tabla de `source` están en `CLAUDE.md §3`. Cada elemento lleva `slot` (`"A"`/`"B"`) en el orden pedido.

Optimización que se espera ver: `summary` con **un** `aggregate(Avg, Min, Max, Count)` por ciudad, `series` con `.values(...)` (sin instanciar modelos) y `[:500]`, ambos cacheados 60 s por ciudad. Nada de calcular promedios en Python iterando filas.

**`GET /api/weather/export/`** — mismos filtros que el histórico, rango obligatorio ≤ 31 días. `StreamingHttpResponse` con `csv.writer` sobre `queryset.values_list(...).iterator()`. Cabeceras: `id,city,temperature,humidity,wind_speed,timestamp`. Nombre: `weather_{cali-medellin}_{date_from}_{date_to}.csv`.

**`GET /api/health/`** — `{"status": "ok"}` si responden BD y Redis; lo usa el healthcheck de compose.

## Migraciones y seed

- `entrypoint.sh`: `python manage.py migrate --noinput`, luego `seed_weather --if-empty` si `SEED_DEMO_DATA=1`, luego `daphne -b 0.0.0.0 -p 8000 config.asgi:application`. `set -e` y nada más.
- `seed_weather`: 7 días de lecturas horarias **sintéticas** para `TRACKED_CITIES` (curva diaria simple + ruido con semilla fija, para que el eval del agente sea reproducible). `--if-empty` no hace nada si ya hay filas. Usa `bulk_create` y **no** emite eventos WS.
- El README dice que esos datos son sintéticos; el agente y la UI los tratan como cualquier otra fila.

## Celery (opcional)

Solo si el resto está terminado. `refresh_tracked_cities` recorre `TRACKED_CITIES` y llama a
`resolve_city_weather(city)`; beat cada 10 min. Vive detrás de `profiles: ["celery"]` en compose.
Sin Celery, los datos nuevos entran cuando alguien carga el dashboard (el servicio inserta al
resolver con `api`/`first_fetch`), y eso basta para que el WebSocket emita.

## Tests críticos

`APITestCase` + `override_settings(CACHES=locmem)` + `unittest.mock.patch` del cliente OpenWeather.
Nunca llames a la API real en tests. Mínimo:

1. `/api/weather/` pagina y filtra por una o dos ciudades y rango; rechaza `date_from > date_to` con 400.
2. `/api/dashboard-data/` exige 2 ciudades distintas; devuelve `summary` correcto con datos sembrados y `slot` en orden.
3. Segunda resolución de la misma ciudad no toca OpenWeather → `source="cache"`.
4. Ciudad sin filas previas → `source="first_fetch"`, `summary.count == 1`.
5. OpenWeather caído + fila en BD → esa ciudad `db_fallback` con `observed_at` de la fila; respuesta 200.
6. Una ciudad cae sin filas y la otra resuelve bien → A `status="ok"`, B `status="error"` con `reference`.
7. Sin `OPENWEATHER_API_KEY` → no hay petición HTTP (mock que falla si se llama) y se usa `db_fallback`.
8. Export devuelve `text/csv` con cabecera y filas de las dos ciudades.
9. `record_weather` emite el evento (mock de `broadcast_weather_created` + `captureOnCommitCallbacks`); `seed_weather` no.
10. Agente: ver [agente.md](agente.md#tests).

Nombres de test que describan el comportamiento: `test_dashboard_uses_db_row_when_provider_fails`.

## Estilo (además de `CLAUDE.md §7`)

Docstring breve en español en cada función pública, vista, consumer y tool. Type hints en firmas públicas.

**Así sí** — vista delgada, el servicio hace el trabajo:

```python
class DashboardDataView(APIView):
    """Datos para comparar dos ciudades: lectura actual, resumen y serie reciente."""

    def get(self, request):
        params = DashboardQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        data = build_dashboard_data(**params.validated_data)
        return Response(data)
```

**Así no** — lógica en la vista, `except` genérico, comentarios que narran:

```python
class DashboardDataView(APIView):
    def get(self, request):
        # Get cities from request
        cities = request.GET.get("cities").split(",")
        result = []
        # Loop over cities
        for c in cities:
            try:
                r = requests.get(f"{URL}?q={c}&appid={settings.OPENWEATHER_API_KEY}")
                logger.info(f"Calling {r.url}")   # filtra la API key al log
                rows = WeatherData.objects.filter(city=c)
                avg = sum(x.temperature for x in rows) / len(rows)
                result.append({...})
            except Exception as e:
                return Response({"error": str(e)})   # 200 con traza al usuario
        return Response(result)
```

**Así sí** — excepción de dominio con nombre:

```python
class WeatherProviderError(Exception):
    """OpenWeather no respondió a tiempo o devolvió un error del servidor."""
```

**Así no** — jerarquías y abstracciones sin segundo uso:

```python
class BaseWeatherProvider(ABC): ...
class OpenWeatherProvider(BaseWeatherProvider): ...
class WeatherProviderFactory: ...
class WeatherRepository(GenericRepository[WeatherData]): ...
```

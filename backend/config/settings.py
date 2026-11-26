import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def env_list(name: str, default: str) -> list[str]:
    """Lee una variable de entorno separada por comas como lista sin vacíos."""
    return [item.strip() for item in os.environ.get(name, default).split(",") if item.strip()]


SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "solo-para-desarrollo")
DEBUG = os.environ.get("DJANGO_DEBUG", "1") == "1"
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,backend")
# Render inyecta el dominio público del servicio; así no hay que copiarlo a mano tras el deploy.
if render_hostname := os.environ.get("RENDER_EXTERNAL_HOSTNAME"):
    ALLOWED_HOSTS.append(render_hostname)

# Autenticación básica de todo el sitio para el deploy público; sin contraseña queda desactivada.
BASIC_AUTH_USERNAME = os.environ.get("BASIC_AUTH_USERNAME", "")
BASIC_AUTH_PASSWORD = os.environ.get("BASIC_AUTH_PASSWORD", "")

INSTALLED_APPS = [
    "daphne",
    "django.contrib.contenttypes",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    "drf_spectacular",
    "channels",
    "weather",
    "agent",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
]

ROOT_URLCONF = "config.urls"

# Solo lo usa la página de Swagger (/api/docs/); la API responde JSON.
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "APP_DIRS": True,
    }
]
ASGI_APPLICATION = "config.asgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("POSTGRES_DB", "weather"),
        "USER": os.environ.get("POSTGRES_USER", "weather"),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", "weather"),
        "HOST": os.environ.get("POSTGRES_HOST", "db"),
        "PORT": os.environ.get("POSTGRES_PORT", "5432"),
    }
}

REDIS_URL = os.environ.get("REDIS_URL", "redis://redis:6379/0")

CACHES = {
    "default": {
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": REDIS_URL,
        "OPTIONS": {"CLIENT_CLASS": "django_redis.client.DefaultClient"},
    }
}
# Si Redis cae, las vistas siguen funcionando sin cache (django-redis loguea el fallo).
DJANGO_REDIS_IGNORE_EXCEPTIONS = True
DJANGO_REDIS_LOG_IGNORED_EXCEPTIONS = True

CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {"hosts": [REDIS_URL]},
    }
}

REST_FRAMEWORK = {
    "DEFAULT_PAGINATION_CLASS": "config.pagination.StandardPagination",
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "UNAUTHENTICATED_USER": None,
    "EXCEPTION_HANDLER": "config.exceptions.api_exception_handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Weather Dashboard API",
    "DESCRIPTION": (
        "Compara el clima de dos ciudades, consulta y exporta su histórico y conversa con un "
        "agente que responde sobre ese histórico.\n\n"
        "- Fechas en ISO 8601 UTC; unidades métricas (°C, %, m/s).\n"
        '- Todo error de la petición tiene la forma `{"detail": "...", "code": "..."}`.\n'
        "- Tiempo real: el WebSocket `/ws/weather/` emite `weather.created` con la lectura "
        "recién guardada (`id`, `city`, `temperature`, `humidity`, `wind_speed`, `timestamp`). "
        "OpenAPI no describe WebSockets, por eso no aparece abajo."
    ),
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
}

OPENWEATHER_API_KEY = os.environ.get("OPENWEATHER_API_KEY", "")
OPENWEATHER_TIMEOUT_SECONDS = float(os.environ.get("OPENWEATHER_TIMEOUT_SECONDS", "5"))
OPENWEATHER_MAX_RETRIES = int(os.environ.get("OPENWEATHER_MAX_RETRIES", "2"))
WEATHER_CACHE_TTL_SECONDS = int(os.environ.get("WEATHER_CACHE_TTL_SECONDS", "600"))

# Cambiar de proveedor es cambiar LLM_MODEL (sintaxis de LiteLLM) y su clave.
LLM_MODEL = os.environ.get("LLM_MODEL", "gpt-4o-mini")
LLM_API_KEY = os.environ.get("LLM_API_KEY", "")
LLM_TIMEOUT_SECONDS = float(os.environ.get("LLM_TIMEOUT_SECONDS", "30"))
# Reintentos de LiteLLM ante errores transitorios del proveedor (503, 429 por minuto, timeout).
LLM_MAX_RETRIES = int(os.environ.get("LLM_MAX_RETRIES", "2"))

CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "http://localhost:5173")
# El front lee el nombre del CSV de esta cabecera; sin exponerla, CORS la oculta.
CORS_EXPOSE_HEADERS = ["Content-Disposition"]

LANGUAGE_CODE = "es"
TIME_ZONE = "UTC"
# Activo para que los mensajes de validación de Django/DRF salgan en español.
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"

# En la imagen de deploy, Django sirve también el frontend compilado (un solo origen, así la
# autenticación básica cubre API, WebSocket y la página sin CORS). En local lo sirve Vite.
FRONTEND_DIST_DIR = BASE_DIR / "frontend_dist"
if FRONTEND_DIST_DIR.is_dir():
    MIDDLEWARE.insert(1, "whitenoise.middleware.WhiteNoiseMiddleware")
    WHITENOISE_ROOT = FRONTEND_DIST_DIR
    WHITENOISE_INDEX_FILE = True
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "default": {"format": "%(asctime)s %(levelname)s %(name)s: %(message)s"},
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "default"},
    },
    "root": {"handlers": ["console"], "level": "INFO"},
    # LiteLLM registra en INFO cada llamada; solo interesan sus avisos y errores.
    "loggers": {"LiteLLM": {"level": "WARNING"}},
}

import logging
import time
from datetime import UTC, datetime

import requests
from django.conf import settings
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

logger = logging.getLogger("weather")

CURRENT_WEATHER_URL = "https://api.openweathermap.org/data/2.5/weather"
CONNECT_TIMEOUT_SECONDS = 3


class WeatherProviderError(Exception):
    """OpenWeather no respondió a tiempo, devolvió un error o no hay API key configurada."""


class CityNotFound(Exception):
    """OpenWeather no reconoce la ciudad pedida."""


def build_session() -> requests.Session:
    """Crea la sesión HTTP con reintentos acotados para errores transitorios de OpenWeather."""
    retry = Retry(
        total=settings.OPENWEATHER_MAX_RETRIES,
        backoff_factor=0.5,
        status_forcelist=[429, 500, 502, 503, 504],
        allowed_methods=["GET"],
    )
    session = requests.Session()
    session.mount("https://", HTTPAdapter(max_retries=retry))
    return session


session = build_session()


def fetch_current(city: str) -> dict:
    """Pide el clima actual de la ciudad a OpenWeather y lo devuelve mapeado al dominio."""
    if not settings.OPENWEATHER_API_KEY:
        raise WeatherProviderError("OPENWEATHER_API_KEY no configurada")

    started = time.monotonic()
    try:
        response = session.get(
            CURRENT_WEATHER_URL,
            params={"q": city, "units": "metric", "appid": settings.OPENWEATHER_API_KEY},
            timeout=(CONNECT_TIMEOUT_SECONDS, settings.OPENWEATHER_TIMEOUT_SECONDS),
        )
    except requests.RequestException as exc:
        # Solo el tipo: el mensaje de requests incluye la URL con el appid.
        logger.warning(
            "OpenWeather falló para %s: %s tras %dms", city, type(exc).__name__, elapsed_ms(started)
        )
        raise WeatherProviderError(type(exc).__name__) from None

    logger.info(
        "OpenWeather %s status=%s latencia=%dms", city, response.status_code, elapsed_ms(started)
    )
    if response.status_code == 404:
        raise CityNotFound(city)
    if response.status_code != 200:
        raise WeatherProviderError(f"status {response.status_code}")
    return map_current_weather(response.json())


def map_current_weather(body: dict) -> dict:
    """Extrae de la respuesta de OpenWeather solo los campos que guardamos."""
    try:
        return {
            "temperature": float(body["main"]["temp"]),
            "humidity": int(body["main"]["humidity"]),
            "wind_speed": float(body["wind"]["speed"]),
            "timestamp": datetime.fromtimestamp(body["dt"], tz=UTC),
        }
    except (KeyError, TypeError, ValueError):
        raise WeatherProviderError("respuesta de OpenWeather incompleta") from None


def elapsed_ms(started: float) -> int:
    """Milisegundos transcurridos desde `started` (time.monotonic)."""
    return int((time.monotonic() - started) * 1000)

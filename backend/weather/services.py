import csv
import logging
import secrets
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import timedelta
from enum import StrEnum

from django.conf import settings
from django.core.cache import cache
from django.db import transaction
from django.db.models import QuerySet
from django.utils import timezone

from weather import openweather, selectors
from weather.models import WeatherData
from weather.openweather import CityNotFound, WeatherProviderError
from weather.realtime import broadcast_weather_created

logger = logging.getLogger("weather")

HISTORY_CACHE_TTL_SECONDS = 60
MAX_HISTORY_HOURS = 168
CSV_COLUMNS = ["id", "city", "temperature", "humidity", "wind_speed", "timestamp"]


class Source(StrEnum):
    """Cómo se obtuvo la lectura actual de una ciudad (ver tabla de `source` en CLAUDE.md)."""

    CACHE = "cache"
    API = "api"
    FIRST_FETCH = "first_fetch"
    DB_FALLBACK = "db_fallback"


class WeatherUnavailable(Exception):
    """OpenWeather falló y la ciudad no tiene ninguna lectura guardada para usar de respaldo."""


@dataclass(frozen=True)
class CityWeather:
    """Lectura actual de una ciudad junto con su origen."""

    reading: dict
    source: Source


def current_weather_key(city: str) -> str:
    """Clave de Redis de la lectura actual de una ciudad."""
    return f"weather:current:{city.lower()}"


def city_history_key(city: str, hours: int) -> str:
    """Clave de Redis del resumen y la serie de una ciudad en una ventana de horas."""
    return f"weather:history:{city.lower()}:{hours}"


def get_cached_current_weather(city: str) -> dict | None:
    """Devuelve el clima actual de la ciudad desde Redis, o None si expiró."""
    return cache.get(current_weather_key(city))


def serialize_reading(row: WeatherData) -> dict:
    """Forma de `current` en la respuesta del dashboard; es también lo que se guarda en cache."""
    return {
        "id": row.id,
        "temperature": row.temperature,
        "humidity": row.humidity,
        "wind_speed": row.wind_speed,
        "timestamp": row.timestamp,
    }


def record_weather(city: str, payload: dict) -> dict:
    """Guarda la lectura de OpenWeather sin duplicar la medición, la deja en cache y, si es
    nueva, la emite por WebSocket."""
    row, created = WeatherData.objects.get_or_create(
        city=city,
        timestamp=payload["timestamp"],
        defaults={
            "temperature": payload["temperature"],
            "humidity": payload["humidity"],
            "wind_speed": payload["wind_speed"],
        },
    )
    reading = serialize_reading(row)
    cache.set(current_weather_key(city), reading, settings.WEATHER_CACHE_TTL_SECONDS)
    if created:
        invalidate_city_history(city)
        # Tras el commit, para que el navegador nunca reciba un id que aún no existe; robust
        # evita que un Redis caído convierta una lectura ya guardada en un 500.
        transaction.on_commit(lambda: broadcast_weather_created(row), robust=True)
    return reading


def invalidate_city_history(city: str) -> None:
    """Borra el resumen y la serie cacheados de la ciudad para todas las ventanas posibles."""
    # delete_many con claves explícitas funciona en cualquier backend de cache (locmem en tests)
    # y evita el SCAN de delete_pattern; son a lo sumo 168 claves.
    cache.delete_many([city_history_key(city, hours) for hours in range(1, MAX_HISTORY_HOURS + 1)])


def resolve_city_weather(city: str) -> CityWeather:
    """Clima actual de una ciudad: cache, luego OpenWeather y, si falla, la última lectura en BD."""
    cached = get_cached_current_weather(city)
    if cached:
        return CityWeather(cached, Source.CACHE)
    try:
        payload = openweather.fetch_current(city)
    except WeatherProviderError:
        return CityWeather(latest_reading_or_raise(city), Source.DB_FALLBACK)
    is_first = not selectors.city_has_readings(city)
    reading = record_weather(city, payload)
    return CityWeather(reading, Source.FIRST_FETCH if is_first else Source.API)


def latest_reading_or_raise(city: str) -> dict:
    """Última lectura guardada de la ciudad para usar de respaldo; WeatherUnavailable si no hay."""
    row = selectors.latest_reading(city)
    if row is None:
        raise WeatherUnavailable(city)
    logger.warning(
        "OpenWeather no disponible para %s; usando lectura id=%s de %s", city, row.id, row.timestamp
    )
    return serialize_reading(row)


def get_city_history(city: str, hours: int) -> dict:
    """Resumen y serie de la ciudad en las últimas `hours` horas, cacheados 60 s."""
    key = city_history_key(city, hours)
    history = cache.get(key)
    if history is None:
        since = timezone.now() - timedelta(hours=hours)
        history = {
            "summary": selectors.city_summary(city, since),
            "series": selectors.city_series(city, since),
        }
        cache.set(key, history, HISTORY_CACHE_TTL_SECONDS)
    return history


def build_city_panel(slot: str, city: str, hours: int) -> dict:
    """Bloque de una ciudad para el dashboard; si falla, el error va dentro del bloque."""
    try:
        weather = resolve_city_weather(city)
    except CityNotFound:
        return city_error(slot, city, "city_not_found", f"No encontramos la ciudad {city}.")
    except WeatherUnavailable:
        return city_error(
            slot, city, "weather_unavailable", f"No pudimos obtener el clima de {city}."
        )
    return {
        "slot": slot,
        "city": city,
        "status": "ok",
        "source": weather.source.value,
        "observed_at": weather.reading["timestamp"],
        "current": weather.reading,
        **get_city_history(city, hours),
    }


def city_error(slot: str, city: str, code: str, detail: str) -> dict:
    """Bloque de error de una ciudad con un código de referencia que también queda en el log."""
    reference = "WX-" + secrets.token_hex(3).upper()
    logger.error("Sin datos para %s (%s) reference=%s", city, code, reference)
    return {
        "slot": slot,
        "city": city,
        "status": "error",
        "error": {"code": code, "detail": detail, "reference": reference},
    }


def build_dashboard_data(cities: list[str], hours: int) -> dict:
    """Arma la comparación de dos ciudades resolviendo cada una por separado (A y B)."""
    return {
        "cities": [
            build_city_panel(slot, city, hours) for slot, city in zip("AB", cities, strict=True)
        ],
        "generated_at": timezone.now(),
    }


class _EchoBuffer:
    """Buffer mínimo para que csv.writer devuelva cada línea en vez de escribirla."""

    def write(self, value: str) -> str:
        return value


def iter_weather_csv(queryset: QuerySet[WeatherData]) -> Iterator[str]:
    """Genera el CSV del histórico línea a línea, sin cargar todas las filas en memoria."""
    writer = csv.writer(_EchoBuffer())
    yield writer.writerow(CSV_COLUMNS)
    for row in queryset.values_list(*CSV_COLUMNS).iterator():
        *values, timestamp = row
        yield writer.writerow([*values, timestamp.isoformat().replace("+00:00", "Z")])

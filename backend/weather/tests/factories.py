from datetime import timedelta

from django.utils import timezone

from weather.models import WeatherData

LOCMEM_CACHE = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}


def create_readings(city: str, temperatures: list[float], hours_ago_start: int = 0) -> list:
    """Crea una lectura por hora hacia atrás desde `hours_ago_start`, en el orden dado."""
    now = timezone.now().replace(microsecond=0)
    return WeatherData.objects.bulk_create(
        WeatherData(
            city=city,
            temperature=temperature,
            humidity=60,
            wind_speed=2.0,
            timestamp=now - timedelta(hours=hours_ago_start + index),
        )
        for index, temperature in enumerate(temperatures)
    )


def provider_payload(temperature: float = 27.4) -> dict:
    """Respuesta de `openweather.fetch_current` ya mapeada, con la hora actual."""
    return {
        "temperature": temperature,
        "humidity": 62,
        "wind_speed": 2.8,
        "timestamp": timezone.now().replace(microsecond=0),
    }

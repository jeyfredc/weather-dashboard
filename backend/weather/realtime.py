from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from rest_framework.fields import DateTimeField

from weather.consumers import WEATHER_GROUP
from weather.models import WeatherData


def weather_event_data(row: WeatherData) -> dict:
    """Cuerpo `data` del evento `weather.created`, con la fecha en el mismo formato que la API."""
    return {
        "id": row.id,
        "city": row.city,
        "temperature": row.temperature,
        "humidity": row.humidity,
        "wind_speed": row.wind_speed,
        "timestamp": DateTimeField().to_representation(row.timestamp),
    }


def broadcast_weather_created(row: WeatherData) -> None:
    """Avisa a todos los navegadores conectados que se guardó una lectura nueva."""
    async_to_sync(get_channel_layer().group_send)(
        WEATHER_GROUP, {"type": "weather.created", "data": weather_event_data(row)}
    )

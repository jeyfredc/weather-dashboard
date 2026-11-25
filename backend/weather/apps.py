import logging

from django.apps import AppConfig
from django.conf import settings


class WeatherConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "weather"

    def ready(self):
        """Avisa una sola vez al arrancar si falta la clave de OpenWeather."""
        if not settings.OPENWEATHER_API_KEY:
            logging.getLogger("weather").warning(
                "OPENWEATHER_API_KEY vacía: las ciudades usarán la última lectura guardada o error."
            )

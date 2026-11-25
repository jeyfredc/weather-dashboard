from django.db import models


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

    def __str__(self) -> str:
        return f"{self.city} {self.timestamp:%Y-%m-%d %H:%M} {self.temperature}°C"

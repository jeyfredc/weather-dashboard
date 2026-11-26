from rest_framework import serializers

from weather.cities import InvalidCityName, normalize_city
from weather.models import WeatherData
from weather.services import MAX_HISTORY_HOURS

MAX_RANGE_DAYS = 31


def parse_cities(value: str, min_count: int, max_count: int) -> list[str]:
    """Convierte "Cali, medellín" en ["Cali", "Medellín"] validando cantidad y que no se repitan."""
    try:
        cities = [normalize_city(name) for name in value.split(",")]
    except InvalidCityName as exc:
        raise serializers.ValidationError(str(exc)) from None
    if not min_count <= len(cities) <= max_count:
        expected = str(min_count) if min_count == max_count else f"entre {min_count} y {max_count}"
        raise serializers.ValidationError(f"Indica {expected} ciudades separadas por coma.")
    if len({city.lower() for city in cities}) != len(cities):
        raise serializers.ValidationError("Las ciudades deben ser distintas.")
    return cities


class WeatherQuerySerializer(serializers.Serializer):
    """Filtros del histórico: una o dos ciudades y un rango opcional de días."""

    cities = serializers.CharField(
        help_text="Una o dos ciudades separadas por coma, p. ej. `Cali,Medellin`."
    )
    date_from = serializers.DateField(required=False, help_text="Día inicial, inclusivo (UTC).")
    date_to = serializers.DateField(
        required=False, help_text="Día final, inclusivo (UTC). Rango máximo: 31 días."
    )

    def validate_cities(self, value: str) -> list[str]:
        """Normaliza y valida la lista de ciudades."""
        return parse_cities(value, min_count=1, max_count=2)

    def validate(self, attrs: dict) -> dict:
        """Exige `date_from <= date_to` y un rango de como máximo 31 días."""
        date_from, date_to = attrs.get("date_from"), attrs.get("date_to")
        if date_from and date_to:
            if date_from > date_to:
                raise serializers.ValidationError(
                    {"date_from": "date_from no puede ser posterior a date_to."}
                )
            if (date_to - date_from).days > MAX_RANGE_DAYS:
                raise serializers.ValidationError(
                    {"date_to": f"El rango no puede superar {MAX_RANGE_DAYS} días."}
                )
        return attrs


class ExportQuerySerializer(WeatherQuerySerializer):
    """Filtros del export CSV: como el histórico, pero con rango obligatorio."""

    date_from = serializers.DateField(help_text="Día inicial, inclusivo (UTC).")
    date_to = serializers.DateField(help_text="Día final, inclusivo (UTC). Rango máximo: 31 días.")


class DashboardQuerySerializer(serializers.Serializer):
    """Parámetros del dashboard: exactamente dos ciudades distintas y la ventana en horas."""

    cities = serializers.CharField(
        help_text="Exactamente dos ciudades distintas separadas por coma: A,B."
    )
    hours = serializers.IntegerField(
        min_value=1,
        max_value=MAX_HISTORY_HOURS,
        default=24,
        help_text="Ventana del resumen y la serie, en horas.",
    )

    def validate_cities(self, value: str) -> list[str]:
        """Normaliza y valida que sean dos ciudades distintas."""
        return parse_cities(value, min_count=2, max_count=2)


class WeatherDataSerializer(serializers.ModelSerializer):
    """Fila del histórico."""

    class Meta:
        model = WeatherData
        fields = ["id", "city", "temperature", "humidity", "wind_speed", "timestamp"]


class CurrentReadingSerializer(serializers.Serializer):
    """Lectura actual de una ciudad dentro del dashboard."""

    id = serializers.IntegerField()
    temperature = serializers.FloatField(help_text="°C")
    humidity = serializers.IntegerField(help_text="%")
    wind_speed = serializers.FloatField(help_text="m/s")
    timestamp = serializers.DateTimeField(help_text="Hora de la medición (UTC).")


class SeriesPointSerializer(serializers.Serializer):
    """Punto de la serie temporal de una ciudad."""

    timestamp = serializers.DateTimeField()
    temperature = serializers.FloatField(help_text="°C")
    humidity = serializers.IntegerField(help_text="%")
    wind_speed = serializers.FloatField(help_text="m/s")


class CitySummarySerializer(serializers.Serializer):
    """Agregados de temperatura de la ventana pedida."""

    avg_temperature = serializers.FloatField(allow_null=True)
    min_temperature = serializers.FloatField(allow_null=True)
    max_temperature = serializers.FloatField(allow_null=True)
    count = serializers.IntegerField(help_text="Lecturas en la ventana.")


class CityErrorSerializer(serializers.Serializer):
    """Error de una sola ciudad; la otra se devuelve normal."""

    code = serializers.ChoiceField(choices=["weather_unavailable", "city_not_found"])
    detail = serializers.CharField()
    reference = serializers.CharField(
        help_text="Código corto (`WX-…`) que también queda en el log del servidor."
    )


class CityPanelSerializer(serializers.Serializer):
    """Resultado de una ciudad: con `status=ok` trae lectura, origen, resumen y serie; con
    `status=error`, solo `error`."""

    slot = serializers.ChoiceField(choices=["A", "B"], help_text="Posición en la comparación.")
    city = serializers.CharField(help_text="Nombre normalizado.")
    status = serializers.ChoiceField(choices=["ok", "error"])
    source = serializers.ChoiceField(
        choices=["cache", "api", "first_fetch", "db_fallback"],
        required=False,
        help_text=(
            "`cache`: lectura vigente en Redis · `api`: recién traída de OpenWeather · "
            "`first_fetch`: primera lectura de la ciudad · `db_fallback`: OpenWeather falló y "
            "se usa la última lectura guardada."
        ),
    )
    observed_at = serializers.DateTimeField(
        required=False, help_text="Hora de la medición, no de la petición."
    )
    current = CurrentReadingSerializer(required=False)
    summary = CitySummarySerializer(required=False)
    series = SeriesPointSerializer(many=True, required=False)
    error = CityErrorSerializer(required=False)


class DashboardDataSerializer(serializers.Serializer):
    """Respuesta de `/api/dashboard-data/`: una entrada por ciudad, en el orden pedido."""

    cities = CityPanelSerializer(many=True)
    generated_at = serializers.DateTimeField()

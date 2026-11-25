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

    cities = serializers.CharField()
    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)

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

    date_from = serializers.DateField()
    date_to = serializers.DateField()


class DashboardQuerySerializer(serializers.Serializer):
    """Parámetros del dashboard: exactamente dos ciudades distintas y la ventana en horas."""

    cities = serializers.CharField()
    hours = serializers.IntegerField(min_value=1, max_value=MAX_HISTORY_HOURS, default=24)

    def validate_cities(self, value: str) -> list[str]:
        """Normaliza y valida que sean dos ciudades distintas."""
        return parse_cities(value, min_count=2, max_count=2)


class WeatherDataSerializer(serializers.ModelSerializer):
    """Fila del histórico."""

    class Meta:
        model = WeatherData
        fields = ["id", "city", "temperature", "humidity", "wind_speed", "timestamp"]

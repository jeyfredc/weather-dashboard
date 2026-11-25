from datetime import UTC, date, datetime, time, timedelta

from django.db.models import Avg, Count, Max, Min, QuerySet

from weather.cities import fold_city
from weather.models import WeatherData

SERIES_MAX_POINTS = 500


def filter_weather(
    cities: list[str], date_from: date | None = None, date_to: date | None = None
) -> QuerySet[WeatherData]:
    """Lecturas de las ciudades pedidas, de la más reciente a la más antigua (días inclusivos)."""
    queryset = WeatherData.objects.filter(city__in=cities)
    if date_from:
        queryset = queryset.filter(timestamp__gte=start_of_day(date_from))
    if date_to:
        queryset = queryset.filter(timestamp__lt=start_of_day(date_to + timedelta(days=1)))
    return queryset.order_by("-timestamp")


def latest_reading(city: str) -> WeatherData | None:
    """Última lectura guardada de la ciudad, o None si nunca se consultó."""
    return WeatherData.objects.filter(city=city).order_by("-timestamp").first()


def city_has_readings(city: str) -> bool:
    """Indica si la ciudad ya tiene alguna lectura en BD."""
    return WeatherData.objects.filter(city=city).exists()


def city_summary(city: str, since: datetime) -> dict:
    """Promedio, mínimo, máximo y conteo de temperatura desde `since`, en una sola consulta."""
    summary = WeatherData.objects.filter(city=city, timestamp__gte=since).aggregate(
        avg_temperature=Avg("temperature"),
        min_temperature=Min("temperature"),
        max_temperature=Max("temperature"),
        count=Count("id"),
    )
    if summary["avg_temperature"] is not None:
        summary["avg_temperature"] = round(summary["avg_temperature"], 1)
    return summary


def city_series(city: str, since: datetime) -> list[dict]:
    """Serie de lecturas desde `since` en orden cronológico, sin instanciar modelos."""
    rows = (
        WeatherData.objects.filter(city=city, timestamp__gte=since)
        .order_by("-timestamp")
        .values("timestamp", "temperature", "humidity", "wind_speed")[:SERIES_MAX_POINTS]
    )
    return list(reversed(rows))


def readings_between(
    city: str | None, start: datetime | None = None, end: datetime | None = None
) -> QuerySet[WeatherData]:
    """Lecturas de una ciudad (o de todas) entre dos instantes inclusivos, más recientes primero."""
    queryset = WeatherData.objects.all()
    if city:
        queryset = queryset.filter(city=city)
    if start:
        queryset = queryset.filter(timestamp__gte=start)
    if end:
        queryset = queryset.filter(timestamp__lte=end)
    return queryset.order_by("-timestamp")


def first_reading_at(city: str) -> datetime | None:
    """Momento de la primera lectura guardada de la ciudad, o None si nunca se consultó."""
    return (
        WeatherData.objects.filter(city=city)
        .order_by("timestamp")
        .values_list("timestamp", flat=True)
        .first()
    )


def cities_with_readings(limit: int | None = None) -> list[str]:
    """Ciudades que tienen lecturas guardadas, en orden alfabético."""
    return list(
        WeatherData.objects.order_by("city").values_list("city", flat=True).distinct()[:limit]
    )


def stored_city_name(city: str) -> str:
    """Nombre guardado de la ciudad sin mirar tildes ni mayúsculas ('Bogotá' → 'Bogota')."""
    wanted = fold_city(city)
    return next((name for name in cities_with_readings() if fold_city(name) == wanted), city)


def start_of_day(day: date) -> datetime:
    """Medianoche UTC del día dado."""
    return datetime.combine(day, time.min, tzinfo=UTC)

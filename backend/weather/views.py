import logging

from django.db import DatabaseError, connection
from django.http import StreamingHttpResponse
from django.utils.text import slugify
from django_redis import get_redis_connection
from redis.exceptions import RedisError
from rest_framework import status
from rest_framework.generics import ListAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from weather.selectors import filter_weather
from weather.serializers import (
    DashboardQuerySerializer,
    ExportQuerySerializer,
    WeatherDataSerializer,
    WeatherQuerySerializer,
)
from weather.services import build_dashboard_data, iter_weather_csv

logger = logging.getLogger("weather")


class HealthView(APIView):
    """Comprueba que respondan Postgres y Redis; lo usa el healthcheck de compose."""

    def get(self, request):
        try:
            connection.ensure_connection()
            get_redis_connection("default").ping()
        except (DatabaseError, RedisError):
            logger.exception("Healthcheck fallido")
            return Response(
                {"detail": "Algún servicio interno no responde.", "code": "dependency_unavailable"},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response({"status": "ok"})


class WeatherListView(ListAPIView):
    """Histórico paginado de una o dos ciudades; siempre lee de PostgreSQL."""

    serializer_class = WeatherDataSerializer

    def get_queryset(self):
        params = WeatherQuerySerializer(data=self.request.query_params)
        params.is_valid(raise_exception=True)
        return filter_weather(**params.validated_data)


class DashboardDataView(APIView):
    """Datos para comparar dos ciudades: lectura actual, origen, resumen y serie reciente."""

    def get(self, request):
        params = DashboardQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        return Response(build_dashboard_data(**params.validated_data))


class WeatherExportView(APIView):
    """Descarga en CSV el histórico de una o dos ciudades en un rango de hasta 31 días."""

    def get(self, request):
        params = ExportQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        filters = params.validated_data
        response = StreamingHttpResponse(
            iter_weather_csv(filter_weather(**filters)), content_type="text/csv; charset=utf-8"
        )
        response["Content-Disposition"] = f'attachment; filename="{export_filename(**filters)}"'
        return response


def export_filename(cities: list[str], date_from, date_to) -> str:
    """Nombre del CSV, p. ej. weather_cali-medellin_2026-11-01_2026-11-24.csv."""
    slug = "-".join(slugify(city) for city in cities)
    return f"weather_{slug}_{date_from:%Y-%m-%d}_{date_to:%Y-%m-%d}.csv"

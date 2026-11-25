import logging

from django.db import DatabaseError, connection
from django_redis import get_redis_connection
from redis.exceptions import RedisError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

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

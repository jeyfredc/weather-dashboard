from drf_spectacular.utils import OpenApiResponse
from rest_framework import serializers


class ErrorSerializer(serializers.Serializer):
    """Forma común de los errores de la API (solo documenta el esquema)."""

    detail = serializers.CharField(help_text="Mensaje legible para el usuario.")
    code = serializers.CharField(help_text="Código estable, p. ej. `invalid_params`.")


def error_response(description: str) -> OpenApiResponse:
    """Respuesta de error de Swagger con el esquema común `{detail, code}`."""
    return OpenApiResponse(ErrorSerializer, description=description)


INVALID_PARAMS = error_response("Parámetros inválidos (`code: invalid_params`).")

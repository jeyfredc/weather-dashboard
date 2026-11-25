from rest_framework.exceptions import ValidationError
from rest_framework.views import exception_handler


def api_exception_handler(exc, context):
    """Da a todo error de DRF la forma del contrato: {"detail": "...", "code": "..."}."""
    response = exception_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, ValidationError):
        response.data = {"detail": first_error_message(exc.detail), "code": "invalid_params"}
    else:
        response.data = {"detail": str(exc.detail), "code": exc.get_codes()}
    return response


def first_error_message(detail, field: str | None = None) -> str:
    """Primer mensaje de un error de validación, prefijado con el campo que lo causó."""
    if isinstance(detail, dict):
        name, errors = next(iter(detail.items()))
        return first_error_message(errors, None if name == "non_field_errors" else name)
    if isinstance(detail, list):
        return first_error_message(detail[0], field)
    return f"{field}: {detail}" if field else str(detail)

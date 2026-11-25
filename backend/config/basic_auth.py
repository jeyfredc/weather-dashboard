import base64
import binascii
import json
import secrets

from django.conf import settings

REALM = "Weather Dashboard"
# El healthcheck de la plataforma no manda credenciales.
OPEN_PATHS = {"/api/health/"}


class BasicAuthMiddleware:
    """Pide usuario y contraseña (HTTP Basic) para todo el sitio: API, frontend y WebSocket.

    Solo se activa si BASIC_AUTH_PASSWORD tiene valor, así que en local no cambia nada. Va en
    ASGI y no como middleware de Django porque este no ve las conexiones WebSocket.
    """

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket") or is_allowed(scope):
            return await self.app(scope, receive, send)
        if scope["type"] == "http":
            return await reject_http(send)
        return await reject_websocket(receive, send)


def is_allowed(scope: dict) -> bool:
    """Deja pasar si la autenticación está apagada, la ruta es abierta o las credenciales valen."""
    return (
        not settings.BASIC_AUTH_PASSWORD
        or scope["path"] in OPEN_PATHS
        or has_valid_credentials(scope)
    )


def has_valid_credentials(scope: dict) -> bool:
    """Compara la cabecera Authorization con las credenciales configuradas, en tiempo constante."""
    header = dict(scope["headers"]).get(b"authorization", b"")
    scheme, _, encoded = header.partition(b" ")
    if scheme.lower() != b"basic":
        return False
    try:
        decoded = base64.b64decode(encoded, validate=True)
    except binascii.Error:
        return False
    username, _, password = decoded.partition(b":")
    # Sin cortocircuito: el tiempo de respuesta no revela si acertó el usuario.
    return secrets.compare_digest(
        username, settings.BASIC_AUTH_USERNAME.encode()
    ) & secrets.compare_digest(password, settings.BASIC_AUTH_PASSWORD.encode())


async def reject_http(send) -> None:
    """Responde 401 con el reto Basic para que el navegador muestre el diálogo de acceso."""
    body = {"detail": "Necesitas usuario y contraseña para entrar.", "code": "no_autenticado"}
    await send(
        {
            "type": "http.response.start",
            "status": 401,
            "headers": [
                (b"content-type", b"application/json"),
                (b"www-authenticate", f'Basic realm="{REALM}", charset="UTF-8"'.encode()),
            ],
        }
    )
    await send({"type": "http.response.body", "body": json.dumps(body).encode()})


async def reject_websocket(receive, send) -> None:
    """Rechaza el handshake del WebSocket; el servidor responde 403."""
    message = await receive()
    if message["type"] == "websocket.connect":
        await send({"type": "websocket.close", "code": 4401})

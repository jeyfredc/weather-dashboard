import base64

from channels.testing import HttpCommunicator, WebsocketCommunicator
from django.test import SimpleTestCase, override_settings

from config.basic_auth import BasicAuthMiddleware


async def inner_app(scope, receive, send):
    """App ASGI mínima: responde 200 por HTTP y acepta el WebSocket."""
    if scope["type"] == "http":
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})
        return
    await receive()
    await send({"type": "websocket.accept"})


def basic_header(username: str, password: str) -> tuple[bytes, bytes]:
    """Cabecera Authorization Basic como la manda el navegador."""
    token = base64.b64encode(f"{username}:{password}".encode())
    return (b"authorization", b"Basic " + token)


app = BasicAuthMiddleware(inner_app)


@override_settings(BASIC_AUTH_USERNAME="evaluador", BASIC_AUTH_PASSWORD="clave-larga")
class BasicAuthTests(SimpleTestCase):
    async def test_rejects_request_without_credentials_with_basic_challenge(self):
        response = await HttpCommunicator(app, "GET", "/api/weather/").get_response()

        self.assertEqual(response["status"], 401)
        headers = dict(response["headers"])
        self.assertTrue(headers[b"www-authenticate"].startswith(b"Basic realm="))
        self.assertIn(b"no_autenticado", response["body"])

    async def test_rejects_wrong_password(self):
        communicator = HttpCommunicator(
            app, "GET", "/", headers=[basic_header("evaluador", "otra")]
        )
        response = await communicator.get_response()

        self.assertEqual(response["status"], 401)

    async def test_rejects_malformed_header(self):
        communicator = HttpCommunicator(
            app, "GET", "/", headers=[(b"authorization", b"Basic no-es-base64!")]
        )
        response = await communicator.get_response()

        self.assertEqual(response["status"], 401)

    async def test_lets_valid_credentials_through(self):
        communicator = HttpCommunicator(
            app, "GET", "/", headers=[basic_header("evaluador", "clave-larga")]
        )
        response = await communicator.get_response()

        self.assertEqual(response["status"], 200)

    async def test_health_stays_open_for_the_platform_healthcheck(self):
        response = await HttpCommunicator(app, "GET", "/api/health/").get_response()

        self.assertEqual(response["status"], 200)

    async def test_rejects_websocket_without_credentials(self):
        communicator = WebsocketCommunicator(app, "/ws/weather/")
        connected, _ = await communicator.connect()

        self.assertFalse(connected)

    async def test_accepts_websocket_with_credentials(self):
        communicator = WebsocketCommunicator(
            app, "/ws/weather/", headers=[basic_header("evaluador", "clave-larga")]
        )
        connected, _ = await communicator.connect()

        self.assertTrue(connected)
        await communicator.disconnect()

    @override_settings(BASIC_AUTH_PASSWORD="")
    async def test_is_disabled_without_password(self):
        response = await HttpCommunicator(app, "GET", "/api/weather/").get_response()

        self.assertEqual(response["status"], 200)


class ApiDocsTests(SimpleTestCase):
    def test_schema_documents_every_endpoint(self):
        response = self.client.get("/api/schema/", HTTP_ACCEPT="application/json")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            set(response.json()["paths"]),
            {
                "/api/health/",
                "/api/weather/",
                "/api/weather/export/",
                "/api/dashboard-data/",
                "/api/agent/conversations/",
                "/api/agent/conversations/{id}/messages/",
            },
        )

    def test_swagger_page_loads(self):
        response = self.client.get("/api/docs/")

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "swagger-ui")

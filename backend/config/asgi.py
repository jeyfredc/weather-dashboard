import os

from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import AllowedHostsOriginValidator
from django.core.asgi import get_asgi_application
from django.urls import path

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

# Django debe inicializarse antes de importar código que toca modelos o settings.
http_application = get_asgi_application()

from config.basic_auth import BasicAuthMiddleware  # noqa: E402
from weather.consumers import WeatherConsumer  # noqa: E402

application = BasicAuthMiddleware(
    ProtocolTypeRouter(
        {
            "http": http_application,
            "websocket": AllowedHostsOriginValidator(
                URLRouter([path("ws/weather/", WeatherConsumer.as_asgi())])
            ),
        }
    )
)

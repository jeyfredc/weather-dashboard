from channels.generic.websocket import AsyncJsonWebsocketConsumer

WEATHER_GROUP = "weather_updates"


class WeatherConsumer(AsyncJsonWebsocketConsumer):
    """Envía al navegador cada lectura nueva de WeatherData; solo emite, no escucha al cliente."""

    async def connect(self):
        """Une la conexión al grupo de actualizaciones y la acepta."""
        await self.channel_layer.group_add(WEATHER_GROUP, self.channel_name)
        await self.accept()

    async def disconnect(self, code):
        """Saca la conexión del grupo al cerrarse."""
        await self.channel_layer.group_discard(WEATHER_GROUP, self.channel_name)

    async def receive_json(self, content, **kwargs):
        """Ignora los mensajes del cliente: el canal es de una sola vía."""

    async def weather_created(self, event):
        """Reenvía el evento `weather.created` del grupo con la forma del contrato."""
        await self.send_json({"type": "weather.created", "data": event["data"]})

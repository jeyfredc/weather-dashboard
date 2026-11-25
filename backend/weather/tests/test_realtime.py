from datetime import UTC, datetime
from unittest.mock import patch

from asgiref.sync import sync_to_async
from channels.testing import WebsocketCommunicator
from django.core.cache import cache
from django.test import SimpleTestCase, TestCase, override_settings

from config.asgi import application
from weather.models import WeatherData
from weather.realtime import broadcast_weather_created
from weather.services import record_weather
from weather.tests.factories import LOCMEM_CACHE, provider_payload

BROADCAST = "weather.services.broadcast_weather_created"
IN_MEMORY_CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}


@override_settings(CACHES=LOCMEM_CACHE)
class RecordWeatherBroadcastTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_record_weather_broadcasts_new_row_after_commit(self):
        payload = provider_payload()
        with patch(BROADCAST) as broadcast:
            with self.captureOnCommitCallbacks(execute=False) as callbacks:
                reading = record_weather("Cali", payload)
            broadcast.assert_not_called()
            for callback in callbacks:
                callback()

        broadcast.assert_called_once()
        self.assertEqual(broadcast.call_args.args[0].id, reading["id"])

    def test_record_weather_does_not_broadcast_duplicate_measurement(self):
        payload = provider_payload()
        record_weather("Cali", payload)

        with patch(BROADCAST) as broadcast:
            with self.captureOnCommitCallbacks(execute=True):
                record_weather("Cali", payload)

        broadcast.assert_not_called()
        self.assertEqual(WeatherData.objects.filter(city="Cali").count(), 1)


@override_settings(CHANNEL_LAYERS=IN_MEMORY_CHANNEL_LAYERS)
class WeatherConsumerTests(SimpleTestCase):
    def communicator(self, origin=b"http://localhost:5173"):
        return WebsocketCommunicator(application, "/ws/weather/", headers=[(b"origin", origin)])

    async def test_consumer_forwards_weather_created_event(self):
        communicator = self.communicator()
        connected, _ = await communicator.connect()
        self.assertTrue(connected)
        row = WeatherData(
            id=812,
            city="Cali",
            temperature=27.4,
            humidity=62,
            wind_speed=2.8,
            timestamp=datetime(2026, 11, 24, 15, tzinfo=UTC),
        )

        await sync_to_async(broadcast_weather_created)(row)

        message = await communicator.receive_json_from()
        self.assertEqual(
            message,
            {
                "type": "weather.created",
                "data": {
                    "id": 812,
                    "city": "Cali",
                    "temperature": 27.4,
                    "humidity": 62,
                    "wind_speed": 2.8,
                    "timestamp": "2026-11-24T15:00:00Z",
                },
            },
        )
        await communicator.disconnect()

    async def test_consumer_ignores_client_messages(self):
        communicator = self.communicator()
        await communicator.connect()

        await communicator.send_json_to({"type": "weather.created", "data": {}})

        self.assertTrue(await communicator.receive_nothing())
        await communicator.disconnect()

    async def test_consumer_rejects_foreign_origin(self):
        connected, _ = await self.communicator(origin=b"http://evil.example").connect()

        self.assertFalse(connected)

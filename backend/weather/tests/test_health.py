from unittest.mock import patch

from django.urls import reverse
from redis.exceptions import ConnectionError as RedisConnectionError
from rest_framework.test import APITestCase


class HealthViewTests(APITestCase):
    def test_health_ok_when_db_and_redis_respond(self):
        with patch("weather.views.get_redis_connection") as redis:
            redis.return_value.ping.return_value = True
            response = self.client.get(reverse("health"))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_health_returns_503_when_redis_is_down(self):
        with patch("weather.views.get_redis_connection") as redis:
            redis.return_value.ping.side_effect = RedisConnectionError("down")
            response = self.client.get(reverse("health"))

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["code"], "dependency_unavailable")

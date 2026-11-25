from unittest.mock import Mock, patch

import requests
from django.test import SimpleTestCase, override_settings

from weather import openweather
from weather.openweather import CityNotFound, WeatherProviderError

OPENWEATHER_BODY = {
    "name": "Cali",
    "dt": 1795964400,
    "main": {"temp": 27.4, "humidity": 62},
    "wind": {"speed": 2.8},
}


@override_settings(OPENWEATHER_API_KEY="secret-key")
class OpenWeatherClientTests(SimpleTestCase):
    def test_maps_response_to_domain_fields(self):
        response = Mock(status_code=200, json=Mock(return_value=OPENWEATHER_BODY))
        with patch.object(openweather.session, "get", return_value=response) as get:
            reading = openweather.fetch_current("Cali")

        self.assertEqual(reading["temperature"], 27.4)
        self.assertEqual(reading["humidity"], 62)
        self.assertEqual(reading["wind_speed"], 2.8)
        self.assertEqual(reading["timestamp"].isoformat(), "2026-11-29T15:00:00+00:00")
        self.assertIsNotNone(get.call_args.kwargs["timeout"])

    def test_404_raises_city_not_found(self):
        with patch.object(openweather.session, "get", return_value=Mock(status_code=404)):
            with self.assertRaises(CityNotFound):
                openweather.fetch_current("Narnia")

    def test_timeout_raises_provider_error_without_leaking_the_key_to_logs(self):
        error = requests.Timeout("https://api.openweathermap.org/...&appid=secret-key")
        with patch.object(openweather.session, "get", side_effect=error):
            with self.assertLogs("weather", level="WARNING") as logs:
                with self.assertRaises(WeatherProviderError):
                    openweather.fetch_current("Cali")

        self.assertNotIn("secret-key", "\n".join(logs.output))

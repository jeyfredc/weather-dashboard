from unittest.mock import patch

from django.core.cache import cache
from django.test import override_settings
from django.urls import reverse
from rest_framework.test import APITestCase

from weather.models import WeatherData
from weather.openweather import CityNotFound, WeatherProviderError
from weather.tests.factories import LOCMEM_CACHE, create_readings, provider_payload

FETCH_CURRENT = "weather.services.openweather.fetch_current"


@override_settings(CACHES=LOCMEM_CACHE, OPENWEATHER_API_KEY="test-key")
class DashboardDataTests(APITestCase):
    def setUp(self):
        cache.clear()

    def get_dashboard(self, cities="Cali,Medellin", **params):
        return self.client.get(reverse("dashboard-data"), {"cities": cities, **params})

    def city(self, response, slot):
        return next(item for item in response.json()["cities"] if item["slot"] == slot)

    def test_dashboard_requires_two_distinct_cities(self):
        for cities in ["Cali", "Cali,cali", "Cali,Medellin,Bogota"]:
            with self.subTest(cities=cities):
                response = self.get_dashboard(cities)
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json()["code"], "invalid_params")

    def test_dashboard_rejects_hours_out_of_range(self):
        response = self.get_dashboard(hours=500)

        self.assertEqual(response.status_code, 400)

    def test_dashboard_returns_slots_in_requested_order_with_summary(self):
        create_readings("Medellin", [20.0, 22.0, 24.0], hours_ago_start=1)
        create_readings("Cali", [26.0], hours_ago_start=1)

        with patch(FETCH_CURRENT, return_value=provider_payload(28.0)):
            response = self.get_dashboard("Medellin,Cali")

        body = response.json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["slot"] for item in body["cities"]], ["A", "B"])
        self.assertEqual([item["city"] for item in body["cities"]], ["Medellin", "Cali"])
        medellin = self.city(response, "A")
        self.assertEqual(medellin["source"], "api")
        self.assertEqual(
            medellin["summary"],
            {"avg_temperature": 23.5, "min_temperature": 20.0, "max_temperature": 28.0, "count": 4},
        )
        self.assertEqual(len(medellin["series"]), 4)
        self.assertEqual(medellin["observed_at"], medellin["current"]["timestamp"])

    def test_second_resolution_uses_cache_without_calling_provider(self):
        create_readings("Cali", [26.0], hours_ago_start=1)
        create_readings("Medellin", [21.0], hours_ago_start=1)
        with patch(FETCH_CURRENT, return_value=provider_payload()):
            self.get_dashboard()

        with patch(FETCH_CURRENT) as fetch:
            response = self.get_dashboard()

        fetch.assert_not_called()
        self.assertEqual(self.city(response, "A")["source"], "cache")
        self.assertEqual(self.city(response, "B")["source"], "cache")

    def test_city_without_history_is_first_fetch_with_single_point(self):
        with patch(FETCH_CURRENT, return_value=provider_payload()):
            response = self.get_dashboard()

        cali = self.city(response, "A")
        self.assertEqual(cali["source"], "first_fetch")
        self.assertEqual(cali["summary"]["count"], 1)
        self.assertEqual(len(cali["series"]), 1)
        self.assertEqual(WeatherData.objects.filter(city="Cali").count(), 1)

    def test_dashboard_uses_db_row_when_provider_fails(self):
        [last_cali] = create_readings("Cali", [24.5], hours_ago_start=3)
        create_readings("Medellin", [21.0], hours_ago_start=3)

        with patch(FETCH_CURRENT, side_effect=WeatherProviderError("timeout")):
            response = self.get_dashboard()

        cali = self.city(response, "A")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(cali["source"], "db_fallback")
        self.assertEqual(cali["current"]["id"], last_cali.id)
        self.assertEqual(
            cali["observed_at"], last_cali.timestamp.isoformat().replace("+00:00", "Z")
        )

    def test_one_city_fails_without_rows_and_the_other_resolves(self):
        create_readings("Cali", [26.0], hours_ago_start=1)

        def fetch(city):
            if city == "Medellin":
                raise WeatherProviderError("timeout")
            return provider_payload()

        with patch(FETCH_CURRENT, side_effect=fetch):
            response = self.get_dashboard()

        cali, medellin = self.city(response, "A"), self.city(response, "B")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(cali["status"], "ok")
        self.assertEqual(medellin["status"], "error")
        self.assertEqual(medellin["error"]["code"], "weather_unavailable")
        self.assertRegex(medellin["error"]["reference"], r"^WX-[0-9A-F]{6}$")
        self.assertNotIn("current", medellin)

    def test_unknown_city_returns_city_not_found_inside_its_block(self):
        with patch(FETCH_CURRENT, side_effect=[provider_payload(), CityNotFound("Narnia")]):
            response = self.get_dashboard("Cali,Narnia")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.city(response, "B")["error"]["code"], "city_not_found")

    @override_settings(OPENWEATHER_API_KEY="")
    def test_without_api_key_no_http_request_is_made_and_db_fallback_is_used(self):
        create_readings("Bogota", [14.0])
        create_readings("Medellin", [22.0])

        with patch(
            "weather.openweather.session.get", side_effect=AssertionError("no debe llamarse")
        ):
            response = self.get_dashboard("Bogota,Medellin")

        self.assertEqual(
            [item["source"] for item in response.json()["cities"]], ["db_fallback"] * 2
        )

    def test_new_reading_invalidates_cached_history(self):
        create_readings("Cali", [26.0], hours_ago_start=1)
        create_readings("Medellin", [21.0], hours_ago_start=1)
        with patch(FETCH_CURRENT, side_effect=WeatherProviderError("timeout")):
            self.get_dashboard()

        with patch(FETCH_CURRENT, return_value=provider_payload()):
            response = self.get_dashboard()

        self.assertEqual(self.city(response, "A")["summary"]["count"], 2)

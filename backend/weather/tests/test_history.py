from datetime import timedelta

from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase

from weather.tests.factories import LOCMEM_CACHE, create_readings


@override_settings(CACHES=LOCMEM_CACHE)
class WeatherHistoryTests(APITestCase):
    def setUp(self):
        create_readings("Cali", [25.0] * 12)
        create_readings("Medellin", [21.0] * 3)
        create_readings("Bogota", [14.0] * 2)

    def test_history_paginates_with_default_page_size(self):
        response = self.client.get(reverse("weather-list"), {"cities": "Cali"})

        body = response.json()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(body["count"], 12)
        self.assertEqual(len(body["results"]), 10)
        self.assertIsNotNone(body["next"])

    def test_history_filters_two_cities_and_normalizes_names(self):
        response = self.client.get(
            reverse("weather-list"), {"cities": " cali ,MEDELLIN", "page_size": 100}
        )

        cities = {row["city"] for row in response.json()["results"]}
        self.assertEqual(response.json()["count"], 15)
        self.assertEqual(cities, {"Cali", "Medellin"})

    def test_history_filters_by_date_range(self):
        create_readings("Cali", [30.0], hours_ago_start=24 * 5)
        old_day = (timezone.now() - timedelta(days=5)).date()

        response = self.client.get(
            reverse("weather-list"), {"cities": "Cali", "date_from": old_day, "date_to": old_day}
        )

        self.assertEqual(response.json()["count"], 1)
        self.assertEqual(response.json()["results"][0]["temperature"], 30.0)

    def test_history_rejects_date_from_after_date_to(self):
        response = self.client.get(
            reverse("weather-list"),
            {"cities": "Cali", "date_from": "2026-11-20", "date_to": "2026-11-10"},
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "invalid_params")
        self.assertIn("date_from", response.json()["detail"])

    def test_history_rejects_range_longer_than_31_days(self):
        response = self.client.get(
            reverse("weather-list"),
            {"cities": "Cali", "date_from": "2026-09-01", "date_to": "2026-11-01"},
        )

        self.assertEqual(response.status_code, 400)

    def test_history_rejects_invalid_city_name(self):
        response = self.client.get(reverse("weather-list"), {"cities": "Cali;DROP TABLE"})

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "invalid_params")

    def test_history_rejects_more_than_two_cities(self):
        response = self.client.get(reverse("weather-list"), {"cities": "Cali,Medellin,Bogota"})

        self.assertEqual(response.status_code, 400)


@override_settings(CACHES=LOCMEM_CACHE)
class WeatherExportTests(APITestCase):
    def test_export_returns_csv_with_header_and_rows_of_both_cities(self):
        create_readings("Cali", [25.0, 26.0])
        create_readings("Medellin", [21.0])
        today = timezone.now().date()

        response = self.client.get(
            reverse("weather-export"),
            {"cities": "Cali,Medellin", "date_from": today - timedelta(days=1), "date_to": today},
        )

        lines = b"".join(response.streaming_content).decode().strip().splitlines()
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response["Content-Type"].startswith("text/csv"))
        self.assertIn(
            'attachment; filename="weather_cali-medellin_', response["Content-Disposition"]
        )
        self.assertEqual(lines[0], "id,city,temperature,humidity,wind_speed,timestamp")
        self.assertEqual(len(lines), 4)
        self.assertEqual({line.split(",")[1] for line in lines[1:]}, {"Cali", "Medellin"})

    def test_export_exposes_filename_header_to_frontend_origin(self):
        today = timezone.now().date()

        response = self.client.get(
            reverse("weather-export"),
            {"cities": "Cali", "date_from": today, "date_to": today},
            HTTP_ORIGIN="http://localhost:5173",
        )

        self.assertIn("Content-Disposition", response["Access-Control-Expose-Headers"])

    def test_export_requires_date_range(self):
        response = self.client.get(reverse("weather-export"), {"cities": "Cali"})

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "invalid_params")

import json
from datetime import timedelta

from django.db.models import Avg, Max, Min
from django.test import TestCase
from django.utils import timezone

from agent.schemas import ConsultarClimaArgs
from agent.tools import consultar_clima, run_tool, tool_schemas
from weather.models import WeatherData
from weather.tests.factories import create_readings


def call(name: str, **arguments):
    """Ejecuta una tool como lo haría el runner, con los argumentos en JSON."""
    return run_tool(name, json.dumps(arguments))


class CalcularEstadisticaTests(TestCase):
    def test_values_match_database_aggregate_with_evidence(self):
        create_readings("Bogota", [12.0, 14.5, 9.0, 18.25] * 8)
        create_readings("Cali", [30.0])

        result = call(
            "calcular_estadistica",
            ciudad="  bogota ",
            metrica="temperature",
            operaciones=["avg", "min", "max"],
        )

        expected = WeatherData.objects.filter(city="Bogota").aggregate(
            avg=Avg("temperature"), min=Min("temperature"), max=Max("temperature")
        )
        evidence = result.output["evidencia"]
        self.assertFalse(result.is_error)
        self.assertEqual(result.arguments["ciudad"], "Bogota")
        self.assertEqual(
            result.output["resultado"],
            {
                "metrica": "temperature",
                "unidad": "°C",
                "valores": {key: round(value, 2) for key, value in expected.items()},
            },
        )
        self.assertEqual(evidence["conteo"], 32)
        self.assertEqual(len(evidence["ids"]), 20)
        latest = WeatherData.objects.filter(city="Bogota").latest("timestamp")
        self.assertEqual(evidence["ids"][0], latest.id)

    def test_date_only_hasta_includes_the_whole_day(self):
        today = timezone.now().replace(hour=12, minute=0, second=0, microsecond=0)
        WeatherData.objects.create(
            city="Cali", temperature=26, humidity=60, wind_speed=2, timestamp=today
        )

        result = call(
            "calcular_estadistica",
            ciudad="Cali",
            metrica="humidity",
            operaciones=["max"],
            desde=f"{today:%Y-%m-%d}",
            hasta=f"{today:%Y-%m-%d}",
        )

        self.assertEqual(result.output["evidencia"]["conteo"], 1)

    def test_rejects_invalid_arguments(self):
        cases = {
            "campo extra": {"sql": "DROP TABLE"},
            "operación no permitida": {"operaciones": ["median"]},
            "fechas invertidas": {"desde": "2026-11-24", "hasta": "2026-11-10"},
            "ciudad con símbolos": {"ciudad": "Cali; DELETE"},
        }
        base = {"ciudad": "Cali", "metrica": "temperature", "operaciones": ["avg"]}
        for label, override in cases.items():
            with self.subTest(label):
                result = call("calcular_estadistica", **{**base, **override})

                self.assertTrue(result.is_error)
                self.assertEqual(result.output["error"], "argumentos_invalidos")
                self.assertTrue(result.output["detalle"])

    def test_city_without_rows_in_range_returns_no_data_with_history_start(self):
        readings = create_readings("Medellin", [21.0, 22.0])

        result = call(
            "calcular_estadistica",
            ciudad="Medellin",
            metrica="temperature",
            operaciones=["avg"],
            desde="2026-10-01",
            hasta="2026-10-05",
        )

        self.assertFalse(result.is_error)
        self.assertEqual(result.output["aviso"], "sin_datos")
        self.assertIsNone(result.output["resultado"])
        self.assertEqual(result.output["evidencia"]["conteo"], 0)
        first = min(reading.timestamp for reading in readings)
        self.assertEqual(
            result.output["evidencia"]["historico_desde"],
            first.isoformat().replace("+00:00", "Z"),
        )


class ConsultarClimaTests(TestCase):
    def test_rows_mode_respects_limit_and_order(self):
        create_readings("Cali", [26.0, 25.0, 24.0, 23.0])

        output = consultar_clima(ConsultarClimaArgs(ciudad="Cali", modo="filas", limite=2))

        rows = output["resultado"]["filas"]
        self.assertEqual([row["temperature"] for row in rows], [26.0, 25.0])
        self.assertEqual(output["evidencia"]["conteo"], 4)

    def test_aggregate_mode_groups_by_city_within_range(self):
        create_readings("Cali", [26.0, 24.0])
        create_readings("Medellin", [20.0])
        now = timezone.now()

        output = consultar_clima(
            ConsultarClimaArgs(desde=now - timedelta(days=1), hasta=now + timedelta(minutes=1))
        )

        cities = {item["ciudad"]: item for item in output["resultado"]["ciudades"]}
        self.assertEqual(cities["Cali"]["conteo"], 2)
        self.assertEqual(cities["Cali"]["temperatura_promedio"], 25.0)
        self.assertEqual(cities["Medellin"]["conteo"], 1)

    def test_requires_city_or_full_range(self):
        result = call("consultar_clima", desde="2026-11-01")

        self.assertEqual(result.output["error"], "argumentos_invalidos")


class ToolRegistryTests(TestCase):
    def test_unknown_tool_is_not_executed(self):
        result = call("ejecutar_sql", query="DELETE FROM weather_weatherdata")

        self.assertTrue(result.is_error)
        self.assertEqual(result.output["error"], "tool_desconocida")
        self.assertEqual(result.arguments, {"query": "DELETE FROM weather_weatherdata"})

    def test_malformed_json_arguments_are_invalid(self):
        result = run_tool("calcular_estadistica", "{ciudad: Cali")

        self.assertEqual(result.output["error"], "argumentos_invalidos")

    def test_persisted_output_is_truncated(self):
        result = run_tool("x" * 2000, "{}")

        self.assertEqual(len(result.output["detalle"]), 500)
        self.assertEqual(set(result.output), {"ok", "error", "detalle"})

    def test_schemas_expose_only_the_two_tools(self):
        names = [tool["function"]["name"] for tool in tool_schemas()]

        self.assertEqual(names, ["consultar_clima", "calcular_estadistica"])

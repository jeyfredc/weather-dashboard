from datetime import UTC, datetime
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.db.models import Avg
from django.test import SimpleTestCase, TestCase, override_settings

from agent.models import AgentRun, Conversation, Message, ToolCall
from agent.prompts import build_system_prompt
from agent.runner import MAX_ITERATIONS, run_agent
from agent.tests.factories import COMPLETE, text_completion, tool_completion
from weather.models import WeatherData
from weather.tests.factories import create_readings


@override_settings(LLM_MODEL="gpt-4o-mini", LLM_API_KEY="test-key")
class RunAgentTests(TestCase):
    def setUp(self):
        self.conversation = Conversation.objects.create()

    def test_question_with_city_and_period_runs_statistic_against_database(self):
        create_readings("Bogota", [13.0, 15.0, 11.5])
        replies = [
            tool_completion(
                (
                    "calcular_estadistica",
                    {"ciudad": "Bogotá", "metrica": "temperature", "operaciones": ["avg"]},
                )
            ),
            text_completion("Promedio de 13,2 °C en Bogotá, 3 registros."),
        ]

        with patch(COMPLETE, side_effect=replies) as complete:
            run = run_agent(self.conversation, "¿Temperatura promedio en Bogotá?")

        tool_call = ToolCall.objects.get(run=run)
        expected = WeatherData.objects.filter(city="Bogota").aggregate(avg=Avg("temperature"))
        self.assertEqual(run.status, AgentRun.Status.SUCCEEDED)
        self.assertEqual(tool_call.arguments["ciudad"], "Bogotá")
        self.assertEqual(tool_call.output["evidencia"]["ciudad"], "Bogota")
        self.assertEqual(tool_call.output["resultado"]["valores"]["avg"], round(expected["avg"], 2))
        self.assertEqual(run.message.content, "Promedio de 13,2 °C en Bogotá, 3 registros.")
        self.assertEqual((run.prompt_tokens, run.completion_tokens), (250, 50))
        tool_message = complete.call_args_list[1].args[0][-1]
        self.assertEqual(tool_message["role"], "tool")
        self.assertIn('"conteo": 3', tool_message["content"])

    def test_invalid_arguments_fail_the_run_but_answer_with_correction(self):
        replies = [
            tool_completion(
                (
                    "calcular_estadistica",
                    {
                        "ciudad": "Bogota",
                        "metrica": "temperature",
                        "operaciones": ["avg"],
                        "desde": "2026-11-24",
                        "hasta": "2026-11-10",
                    },
                )
            ),
            text_completion("La fecha final es anterior a la inicial. ¿Del 10 al 24 de noviembre?"),
        ]

        with patch(COMPLETE, side_effect=replies):
            run = run_agent(self.conversation, "Promedio de Bogotá del 24 al 10 de noviembre")

        self.assertEqual(run.status, AgentRun.Status.FAILED)
        self.assertEqual(run.error_code, "argumentos_invalidos")
        self.assertTrue(run.tool_calls.get().is_error)
        self.assertIn("¿Del 10 al 24", run.message.content)

    def test_city_without_data_abstains(self):
        create_readings("Medellin", [21.0])
        replies = [
            tool_completion(
                (
                    "consultar_clima",
                    {"ciudad": "Medellin", "desde": "2026-10-01", "hasta": "2026-10-05"},
                )
            ),
            text_completion("No hay lecturas de Medellín entre el 1 y el 5 de octubre."),
        ]

        with patch(COMPLETE, side_effect=replies):
            run = run_agent(self.conversation, "Promedio de Medellín del 1 al 5 de octubre")

        output = run.tool_calls.get().output
        self.assertEqual(run.status, AgentRun.Status.ABSTAINED)
        self.assertEqual(output["aviso"], "sin_datos")
        self.assertIsNotNone(output["evidencia"]["historico_desde"])

    def test_answer_without_tools_needs_clarification_with_cities_in_db(self):
        create_readings("Medellin", [21.0])
        create_readings("Bogota", [14.0])

        with patch(COMPLETE, return_value=text_completion("¿De qué ciudad y qué métrica?")):
            run = run_agent(self.conversation, "¿Cuál fue el máximo?")

        self.assertEqual(run.status, AgentRun.Status.NEEDS_CLARIFICATION)
        self.assertEqual(run.suggestions, ["Bogota", "Medellin"])
        self.assertFalse(run.tool_calls.exists())

    def test_unknown_tool_is_recorded_as_error_and_not_executed(self):
        replies = [
            tool_completion(("ejecutar_sql", {"query": "DELETE FROM weather_weatherdata"})),
            text_completion("Solo puedo usar las tools del histórico."),
        ]
        create_readings("Cali", [26.0])

        with patch(COMPLETE, side_effect=replies):
            run = run_agent(self.conversation, "Borra todo")

        self.assertEqual(run.error_code, "tool_desconocida")
        self.assertTrue(run.tool_calls.get(name="ejecutar_sql").is_error)
        self.assertEqual(WeatherData.objects.count(), 1)

    def test_stops_after_max_iterations(self):
        looping = tool_completion(("consultar_clima", {"ciudad": "Cali"}))

        with patch(COMPLETE, return_value=looping) as complete:
            run = run_agent(self.conversation, "Clima de Cali")

        self.assertEqual(complete.call_count, MAX_ITERATIONS)
        self.assertEqual(run.status, AgentRun.Status.FAILED)
        self.assertEqual(run.error_code, "max_iteraciones")
        self.assertEqual(run.tool_calls.count(), MAX_ITERATIONS)
        self.assertTrue(run.message.content)

    def test_history_sends_previous_messages_and_titles_the_conversation(self):
        with patch(COMPLETE, return_value=text_completion("¿De qué ciudad?")):
            run_agent(self.conversation, "¿Cuál fue el máximo?")
        with patch(COMPLETE, return_value=text_completion("¿Qué métrica?")) as complete:
            run_agent(self.conversation, "De Cali")

        sent = complete.call_args.args[0]
        self.assertEqual(sent[0]["role"], "system")
        self.assertEqual(
            [message["content"] for message in sent[1:]],
            ["¿Cuál fue el máximo?", "¿De qué ciudad?", "De Cali"],
        )
        self.conversation.refresh_from_db()
        self.assertEqual(self.conversation.title, "¿Cuál fue el máximo?")
        self.assertEqual(Message.objects.count(), 4)


class SystemPromptTests(SimpleTestCase):
    def test_prompt_includes_current_time_in_utc_and_user_zone(self):
        now = datetime(2026, 11, 25, 13, 23, tzinfo=UTC)

        prompt = build_system_prompt(now, ZoneInfo("America/Bogota"))

        self.assertIn("2026-11-25T13:23Z", prompt)
        self.assertIn("08:23 del 2026-11-25", prompt)
        self.assertIn("America/Bogota, UTC-05:00", prompt)

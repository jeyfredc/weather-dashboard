from unittest.mock import patch

import litellm
from django.test import override_settings
from django.urls import reverse
from rest_framework.test import APITestCase

from agent.llm import AgentUnavailable, complete
from agent.models import AgentRun, Conversation, Message
from agent.tests.factories import COMPLETE, text_completion, tool_completion
from weather.tests.factories import create_readings

SECRET_IN_ERROR = "Incorrect API key provided: sk-secreta-123"


@override_settings(LLM_MODEL="gpt-4o-mini", LLM_API_KEY="test-key")
class AgentApiTests(APITestCase):
    def setUp(self):
        self.conversation = Conversation.objects.create(title="Bogotá")

    def messages_url(self, pk=None):
        return reverse("agent-messages", args=[pk or self.conversation.pk])

    def ask(self, content="¿Temperatura promedio en Bogotá?"):
        return self.client.post(self.messages_url(), {"content": content}, format="json")

    def test_create_and_list_conversations(self):
        created = self.client.post(reverse("agent-conversations"), {}, format="json")
        listed = self.client.get(reverse("agent-conversations"))

        self.assertEqual(created.status_code, 201)
        self.assertEqual([item["id"] for item in listed.json()][0], created.json()["id"])

    def test_post_message_returns_answer_with_run_summary(self):
        create_readings("Bogota", [13.0, 15.0])
        replies = [
            tool_completion(
                ("consultar_clima", {"ciudad": "Bogota"}),
                (
                    "calcular_estadistica",
                    {"ciudad": "Bogota", "metrica": "temperature", "operaciones": ["avg", "max"]},
                ),
            ),
            text_completion("Promedio de 14,0 °C en Bogotá, 2 registros."),
        ]

        with patch(COMPLETE, side_effect=replies):
            response = self.ask()

        body = response.json()
        run = body["run"]
        self.assertEqual(response.status_code, 201)
        self.assertEqual(body["message"]["role"], "assistant")
        self.assertEqual(body["message"]["run"]["id"], run["id"])
        self.assertEqual(run["status"], "succeeded")
        self.assertEqual(run["model"], "gpt-4o-mini")
        self.assertEqual(run["tool_count"], 2)
        self.assertRegex(run["reference"], r"^run_[0-9a-f]{4}$")
        self.assertEqual(
            [call["result_summary"] for call in run["tool_calls"]],
            ["2 filas", "14,0 · 15,0 (n = 2)"],
        )
        self.assertEqual(
            run["tool_calls"][1]["arguments_summary"], "Bogota · temperature · avg, max"
        )
        self.assertEqual(len(run["evidence"]), 1)
        self.assertEqual(run["evidence"][0]["metrica"], "temperature")
        self.assertEqual(run["evidence"][0]["conteo"], 2)
        self.assertNotIn("output", str(body))

    def test_rejects_empty_message(self):
        response = self.ask("   ")

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "invalid_params")

    def test_rejects_unknown_timezone(self):
        response = self.client.post(
            self.messages_url(), {"content": "Hola", "timezone": "Marte/Olympus"}, format="json"
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Message.objects.count(), 0)

    def test_browser_timezone_reaches_the_system_prompt(self):
        with patch(COMPLETE, return_value=text_completion("Son las 08:23.")) as complete:
            self.client.post(
                self.messages_url(),
                {"content": "¿Qué hora es?", "timezone": "America/Bogota"},
                format="json",
            )

        system_prompt = complete.call_args.args[0][0]["content"]
        self.assertIn("America/Bogota", system_prompt)

    def test_unknown_conversation_returns_404(self):
        response = self.client.get(self.messages_url(pk=9999))

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["code"], "not_found")

    @override_settings(LLM_API_KEY="")
    def test_without_llm_key_returns_503_and_keeps_the_question(self):
        response = self.ask()

        run = AgentRun.objects.get()
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["code"], "llm_no_configurado")
        self.assertEqual(response.json()["run_reference"], run.reference)
        self.assertEqual(run.status, AgentRun.Status.FAILED)
        self.assertEqual(Message.objects.get().role, Message.Role.USER)

    def test_llm_timeout_returns_504_without_provider_text(self):
        timeout = litellm.exceptions.Timeout(SECRET_IN_ERROR, "gpt-4o-mini", "openai")

        with patch("agent.llm.litellm.completion", side_effect=timeout):
            response = self.ask()

        self.assertEqual(response.status_code, 504)
        self.assertEqual(response.json()["code"], "llm_timeout")
        self.assertNotIn("sk-secreta", response.content.decode())
        self.assertEqual(AgentRun.objects.get().error_code, "llm_timeout")

    def test_get_messages_embeds_runs_without_n_plus_one(self):
        create_readings("Bogota", [13.0])
        for _ in range(3):
            replies = [
                tool_completion(("consultar_clima", {"ciudad": "Bogota"})),
                text_completion("1 registro en Bogotá."),
            ]
            with patch(COMPLETE, side_effect=replies):
                self.ask()

        with self.assertNumQueries(3):
            response = self.client.get(self.messages_url())

        messages = response.json()
        self.assertEqual(len(messages), 6)
        self.assertIsNone(messages[0]["run"])
        run = messages[1]["run"]
        self.assertEqual(run["tool_count"], 1)
        self.assertIsNotNone(run["duration_ms"])
        self.assertEqual(run["tool_calls"][0]["arguments_summary"], "ciudad=Bogota")


@override_settings(LLM_MODEL="gpt-4o-mini", LLM_API_KEY="test-key")
class LlmErrorMappingTests(APITestCase):
    def test_provider_errors_map_to_stable_codes(self):
        cases = {
            "llm_rate_limit": litellm.exceptions.RateLimitError(
                SECRET_IN_ERROR, "openai", "gpt-4o-mini"
            ),
            "llm_timeout": litellm.exceptions.APIConnectionError(
                SECRET_IN_ERROR, "openai", "gpt-4o-mini"
            ),
            "llm_error": litellm.exceptions.AuthenticationError(
                SECRET_IN_ERROR, "openai", "gpt-4o-mini"
            ),
        }
        for code, error in cases.items():
            with self.subTest(code), patch("agent.llm.litellm.completion", side_effect=error):
                with self.assertRaises(AgentUnavailable) as raised:
                    complete([{"role": "user", "content": "hola"}], [])

                self.assertEqual(raised.exception.code, code)
                self.assertNotIn("sk-secreta", str(raised.exception))

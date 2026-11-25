import json
import logging
from zoneinfo import ZoneInfo

from django.conf import settings
from django.utils import timezone

from agent import llm
from agent.llm import AgentUnavailable, Completion, ToolRequest
from agent.models import AgentRun, Conversation, Message, ToolCall
from agent.prompts import build_system_prompt
from agent.tools import run_tool, tool_schemas
from weather.selectors import cities_with_readings

logger = logging.getLogger("agent")

# "El clima" de una ciudad son 1 consulta + 3 estadísticas (una por métrica) + la respuesta.
MAX_ITERATIONS = 6
HISTORY_LIMIT = 10
DEFAULT_ZONE = ZoneInfo("UTC")
MAX_SUGGESTIONS = 4
TITLE_LENGTH = 60
MAX_ITERATIONS_ANSWER = (
    "No logré completar la consulta en los pasos permitidos. Prueba con una pregunta más "
    "concreta: ciudad, fechas y métrica."
)
EMPTY_ANSWER = "No pude redactar una respuesta. Intenta reformular la pregunta."


def run_agent(
    conversation: Conversation, user_text: str, user_zone: ZoneInfo = DEFAULT_ZONE
) -> AgentRun:
    """Guarda la pregunta, ejecuta el bucle LLM ↔ tools y deja el run con su estado final.
    `user_zone` es la zona horaria del navegador, para entender "hoy" o "a las 7" en hora local."""
    Message.objects.create(conversation=conversation, role=Message.Role.USER, content=user_text)
    if not conversation.title:
        conversation.title = user_text[:TITLE_LENGTH]
        conversation.save(update_fields=["title"])
    # Nace como failed: si el proceso muere a mitad, el run nunca aparece como exitoso.
    run = AgentRun.objects.create(
        conversation=conversation, model=settings.LLM_MODEL, status=AgentRun.Status.FAILED
    )
    messages = [
        {"role": "system", "content": build_system_prompt(timezone.now(), user_zone)},
        *conversation_history(conversation),
    ]
    outputs = []
    usage = {"prompt_tokens": 0, "completion_tokens": 0}
    for _ in range(MAX_ITERATIONS):
        try:
            completion = llm.complete(messages, tool_schemas())
        except AgentUnavailable as exc:
            logger.error("Run %s sin respuesta del LLM: %s", run.reference, exc.code)
            return finish_run(run, AgentRun.Status.FAILED, usage, error_code=exc.code)
        add_usage(usage, completion)
        if not completion.tool_requests:
            status, error_code = run_outcome(outputs)
            return finish_run(run, status, usage, error_code, completion.content or EMPTY_ANSWER)
        messages.append(assistant_tool_message(completion))
        for request in completion.tool_requests:
            output = record_tool_call(run, request)
            outputs.append(output)
            messages.append(
                {
                    "role": "tool",
                    "tool_call_id": request.id,
                    "content": json.dumps(output, ensure_ascii=False),
                }
            )
    logger.warning("Run %s agotó las %s iteraciones", run.reference, MAX_ITERATIONS)
    return finish_run(run, AgentRun.Status.FAILED, usage, "max_iteraciones", MAX_ITERATIONS_ANSWER)


def conversation_history(conversation: Conversation) -> list[dict]:
    """Últimos mensajes visibles de la conversación, en orden cronológico."""
    recent = conversation.messages.order_by("-created_at", "-id")[:HISTORY_LIMIT]
    return [{"role": message.role, "content": message.content} for message in reversed(recent)]


def assistant_tool_message(completion: Completion) -> dict:
    """Turno del asistente que pide tools, en el formato que el LLM espera de vuelta."""
    return {
        "role": "assistant",
        "content": completion.content,
        "tool_calls": [
            {
                "id": request.id,
                "type": "function",
                "function": {"name": request.name, "arguments": request.arguments},
            }
            for request in completion.tool_requests
        ],
    }


def record_tool_call(run: AgentRun, request: ToolRequest) -> dict:
    """Ejecuta una tool pedida por el LLM, la guarda como ToolCall y devuelve su salida saneada."""
    result = run_tool(request.name, request.arguments)
    ToolCall.objects.create(
        run=run,
        name=request.name[:40],
        arguments=result.arguments,
        output=result.output,
        is_error=result.is_error,
        duration_ms=result.duration_ms,
    )
    return result.output


def run_outcome(outputs: list[dict]) -> tuple[str, str]:
    """Estado y código de error del run según lo que devolvieron sus tools."""
    if not outputs:
        return AgentRun.Status.NEEDS_CLARIFICATION, ""
    errors = [output["error"] for output in outputs if not output["ok"]]
    if errors:
        return AgentRun.Status.FAILED, errors[0]
    has_data = any(output.get("resultado") is not None for output in outputs)
    if not has_data:
        return AgentRun.Status.ABSTAINED, ""
    return AgentRun.Status.SUCCEEDED, ""


def add_usage(usage: dict, completion: Completion) -> None:
    """Suma los tokens de una llamada al total del run."""
    usage["prompt_tokens"] += completion.prompt_tokens or 0
    usage["completion_tokens"] += completion.completion_tokens or 0


def finish_run(
    run: AgentRun, status: str, usage: dict, error_code: str = "", answer: str | None = None
) -> AgentRun:
    """Cierra el run y, si hay respuesta, la guarda como mensaje del asistente."""
    run.status = status
    run.error_code = error_code
    run.finished_at = timezone.now()
    run.prompt_tokens = usage["prompt_tokens"]
    run.completion_tokens = usage["completion_tokens"]
    if status == AgentRun.Status.NEEDS_CLARIFICATION:
        run.suggestions = cities_with_readings(MAX_SUGGESTIONS)
    run.save()
    if answer is not None:
        Message.objects.create(
            conversation=run.conversation, role=Message.Role.ASSISTANT, content=answer, run=run
        )
    return run

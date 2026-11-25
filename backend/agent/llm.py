import logging
from dataclasses import dataclass, field

import litellm
import openai
from django.conf import settings

logger = logging.getLogger("agent")

# Sin esto LiteLLM imprime enlaces de ayuda en cada error, fuera del sistema de logging.
litellm.suppress_debug_info = True


class AgentUnavailable(Exception):
    """El LLM no está configurado o el proveedor falló; `code` es el código estable del contrato."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass
class ToolRequest:
    """Una tool que el modelo pidió ejecutar, con sus argumentos en JSON crudo."""

    id: str
    name: str
    arguments: str


@dataclass
class Completion:
    """Lo que usamos de una respuesta del LLM: texto, tools pedidas y tokens."""

    content: str | None
    tool_requests: list[ToolRequest] = field(default_factory=list)
    prompt_tokens: int | None = None
    completion_tokens: int | None = None


def is_configured() -> bool:
    """Indica si hay modelo y clave para llamar al LLM."""
    return bool(settings.LLM_MODEL and settings.LLM_API_KEY)


def complete(messages: list[dict], tools: list[dict]) -> Completion:
    """Única llamada a LiteLLM: modelo de LLM_MODEL, timeout y errores traducidos a códigos."""
    if not is_configured():
        raise AgentUnavailable("llm_no_configurado")
    try:
        response = litellm.completion(
            model=settings.LLM_MODEL,
            api_key=settings.LLM_API_KEY,
            messages=messages,
            tools=tools,
            # Sin temperature: cada proveedor usa su valor por defecto (Gemini 3 empeora con 0).
            timeout=settings.LLM_TIMEOUT_SECONDS,
            num_retries=settings.LLM_MAX_RETRIES,
        )
    except litellm.exceptions.RateLimitError as exc:
        raise provider_error("llm_rate_limit", exc) from None
    except (litellm.exceptions.Timeout, litellm.exceptions.APIConnectionError) as exc:
        raise provider_error("llm_timeout", exc) from None
    except openai.OpenAIError as exc:
        # Todas las excepciones de LiteLLM heredan de las del SDK de OpenAI.
        raise provider_error("llm_error", exc) from None
    return to_completion(response)


def provider_error(code: str, exc: Exception) -> AgentUnavailable:
    """Loguea solo el tipo de excepción: su texto puede traer la clave o el prompt."""
    logger.warning("LLM %s falló: %s (%s)", settings.LLM_MODEL, code, type(exc).__name__)
    return AgentUnavailable(code)


def to_completion(response) -> Completion:
    """Extrae texto, tool calls y uso de tokens de la respuesta de LiteLLM."""
    message = response.choices[0].message
    usage = getattr(response, "usage", None)
    return Completion(
        content=message.content,
        tool_requests=[
            ToolRequest(id=call.id, name=call.function.name, arguments=call.function.arguments)
            for call in message.tool_calls or []
        ],
        prompt_tokens=getattr(usage, "prompt_tokens", None),
        completion_tokens=getattr(usage, "completion_tokens", None),
    )

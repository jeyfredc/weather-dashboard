import json

from agent.llm import Completion, ToolRequest

COMPLETE = "agent.llm.complete"


def tool_completion(*calls: tuple[str, dict]) -> Completion:
    """Respuesta del LLM que pide ejecutar las tools dadas como (nombre, argumentos)."""
    return Completion(
        content=None,
        tool_requests=[
            ToolRequest(id=f"call_{index}", name=name, arguments=json.dumps(arguments))
            for index, (name, arguments) in enumerate(calls)
        ],
        prompt_tokens=100,
        completion_tokens=20,
    )


def text_completion(text: str) -> Completion:
    """Respuesta final del LLM, sin tools."""
    return Completion(content=text, prompt_tokens=150, completion_tokens=30)

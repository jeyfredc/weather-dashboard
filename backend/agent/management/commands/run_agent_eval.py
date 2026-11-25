import json
import time
from datetime import datetime
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db.models import Avg, Count, Max, Min
from django.utils import timezone

from agent import llm
from agent.models import AgentRun, Conversation, ToolCall
from agent.runner import run_agent
from agent.views import LLM_ERROR_STATUS
from weather.cities import fold_city
from weather.models import WeatherData
from weather.selectors import stored_city_name

EVALS_DIR = Path(__file__).resolve().parents[2] / "evals"
OK, FAILED, SKIPPED = "ok", "fallo", "omitido"
ABSTENTION_STATUSES = {AgentRun.Status.ABSTAINED, AgentRun.Status.NEEDS_CLARIFICATION}
AGGREGATES = {"avg": Avg, "min": Min, "max": Max}


class Command(BaseCommand):
    help = "Corre el eval set del agente contra el LLM configurado y el histórico real en BD."

    def add_arguments(self, parser):
        parser.add_argument("--case", help="Corre solo el caso con este id.")
        parser.add_argument(
            "--pausa",
            type=float,
            default=0,
            help="Segundos de espera entre casos (capas gratuitas con pocas peticiones/minuto).",
        )

    def handle(self, *args, case: str | None = None, pausa: float = 0, **options):
        if not llm.is_configured():
            raise CommandError("LLM no configurado: define LLM_MODEL y LLM_API_KEY en .env.")
        results = []
        for index, item in enumerate(load_cases(case)):
            if index and pausa:
                time.sleep(pausa)
            result = evaluate_case(item)
            self.stdout.write(f"{result['id']:<22} · {result['resultado']:<7} · {result['motivo']}")
            results.append(result)
        score = format_score(results)
        self.stdout.write(f"\nScore ({settings.LLM_MODEL}): {score}")
        if case is None:
            save_results(results, score)
            self.stdout.write(f"Resultados guardados en {EVALS_DIR / 'resultados.json'}")


def load_cases(case_id: str | None) -> list[dict]:
    """Casos de evals/preguntas.json, o solo el pedido con --case."""
    cases = json.loads((EVALS_DIR / "preguntas.json").read_text(encoding="utf-8"))
    if case_id is None:
        return cases
    selected = [item for item in cases if item["id"] == case_id]
    if not selected:
        raise CommandError(f"No existe el caso '{case_id}'.")
    return selected


def evaluate_case(case: dict) -> dict:
    """Ejecuta el agente con la pregunta del caso y lo compara con lo esperado."""
    # Conversación desechable: el eval no debe aparecer en el selector del chat.
    conversation = Conversation.objects.create(title=f"[eval] {case['id']}")
    try:
        run = run_agent(conversation, case["pregunta"])
        verdict, reason = check_run(run, case["espera"])
        if verdict == FAILED and "o_bien" in case:
            alternative, _ = check_run(run, case["o_bien"])
            if alternative == OK:
                verdict, reason = OK, "corrigió las fechas por su cuenta"
    finally:
        conversation.delete()
    return {"id": case["id"], "resultado": verdict, "motivo": reason or run.status}


def check_run(run: AgentRun, expected: dict) -> tuple[str, str]:
    """Compara status, tools, argumentos y avisos del run con `expected`."""
    calls = list(run.tool_calls.all())
    if run.error_code in LLM_ERROR_STATUS:
        return FAILED, f"el LLM falló: {run.error_code}"
    if expected.get("sin_tools") and calls:
        return FAILED, f"llamó tools: {', '.join(call.name for call in calls)}"
    if "status" in expected and run.status != expected["status"]:
        return FAILED, f"status {run.status}, se esperaba {expected['status']}"
    if "error_code" in expected and run.error_code != expected["error_code"]:
        return FAILED, f"error_code '{run.error_code}'"
    if "aviso" in expected and not any(
        call.output.get("aviso") == expected["aviso"] for call in calls
    ):
        return FAILED, f"ninguna tool devolvió aviso '{expected['aviso']}'"
    if expected.get("abstencion") and calls and run.status not in ABSTENTION_STATUSES:
        return FAILED, f"no se abstuvo: {run.status}"
    if "tool" in expected:
        return check_tool(calls, expected)
    return OK, ""


def check_tool(calls: list[ToolCall], expected: dict) -> tuple[str, str]:
    """Busca la tool esperada con los argumentos esperados y, si se pide, contrasta con la BD."""
    matching = [
        call
        for call in calls
        if call.name == expected["tool"]
        and not call.is_error
        and contains_args(call.arguments, expected.get("args", {}))
    ]
    if not matching:
        used = "; ".join(f"{call.name}({call.arguments})" for call in calls) or "ninguna"
        return FAILED, f"no llamó {expected['tool']} con {expected.get('args')}; usó: {used}"
    if expected.get("comparar_con_bd"):
        return compare_with_database(matching[-1], expected["tolerancia"])
    return OK, ""


def contains_args(actual: dict, expected: dict) -> bool:
    """Los args esperados están en los reales: listas como subconjunto, textos por prefijo."""
    for key, value in expected.items():
        if isinstance(value, list):
            if not set(value) <= set(actual.get(key) or []):
                return False
        elif not fold_city(str(actual.get(key) or "")).startswith(fold_city(str(value))):
            return False
    return True


def compare_with_database(call: ToolCall, tolerance: float) -> tuple[str, str]:
    """Recalcula con un aggregate directo del ORM (no con la tool) y compara cada valor."""
    args = call.arguments
    rows = WeatherData.objects.filter(city=stored_city_name(args["ciudad"]))
    if args.get("desde"):
        rows = rows.filter(timestamp__gte=datetime.fromisoformat(args["desde"]))
    if args.get("hasta"):
        rows = rows.filter(timestamp__lte=datetime.fromisoformat(args["hasta"]))
    operations = {op: AGGREGATES[op](args["metrica"]) for op in args["operaciones"]}
    expected = rows.aggregate(**operations, count=Count("id"))
    if not expected.pop("count"):
        return SKIPPED, "sin lecturas en BD para ese rango; consulta la ciudad antes del eval"
    if call.output.get("resultado") is None:
        return FAILED, "la tool no devolvió valores aunque hay lecturas"
    actual = call.output["resultado"]["valores"]
    for op, value in expected.items():
        if abs(actual[op] - value) > tolerance:
            return FAILED, f"{op}: {actual[op]} vs {value:.2f} en BD"
    return OK, "valores dentro de la tolerancia"


def format_score(results: list[dict]) -> str:
    """Score sobre los casos evaluados (sin omitidos), p. ej. '6/7 = 85,7 %'."""
    evaluated = [result for result in results if result["resultado"] != SKIPPED]
    passed = sum(result["resultado"] == OK for result in evaluated)
    if not evaluated:
        return "sin casos evaluables"
    percent = f"{100 * passed / len(evaluated):.1f}".replace(".", ",")
    skipped = len(results) - len(evaluated)
    suffix = f" ({skipped} omitidos)" if skipped else ""
    return f"{passed}/{len(evaluated)} = {percent} %{suffix}"


def save_results(results: list[dict], score: str) -> None:
    """Guarda el último resultado con fecha y modelo, para citarlo en el README."""
    payload = {
        "fecha": timezone.now().isoformat(timespec="seconds"),
        "modelo": settings.LLM_MODEL,
        "score": score,
        "casos": results,
    }
    (EVALS_DIR / "resultados.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

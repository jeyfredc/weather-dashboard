import json
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime

from django.db.models import Avg, Count, Max, Min, QuerySet
from pydantic import BaseModel, ValidationError

from agent.schemas import CalcularEstadisticaArgs, ConsultarClimaArgs, PeriodArgs
from weather.selectors import first_reading_at, readings_between, stored_city_name

logger = logging.getLogger("agent")

AGGREGATES = {"avg": Avg, "min": Min, "max": Max}
UNITS = {"temperature": "°C", "humidity": "%", "wind_speed": "m/s"}
ROW_FIELDS = ("id", "city", "temperature", "humidity", "wind_speed", "timestamp")
EVIDENCE_MAX_IDS = 20
MAX_TEXT_LENGTH = 500
OUTPUT_KEYS = ("ok", "resultado", "evidencia", "aviso", "error", "detalle")


def iso(value: datetime | None) -> str | None:
    """Fecha en ISO 8601 UTC con sufijo Z, como la API REST."""
    if value is None:
        return None
    return value.astimezone(UTC).isoformat().replace("+00:00", "Z")


def range_aggregates() -> dict:
    """Agregados que necesita la evidencia: conteo, rango real de fechas e ids extremos."""
    return {
        "count": Count("id"),
        "first": Min("timestamp"),
        "last": Max("timestamp"),
        "id_min": Min("id"),
        "id_max": Max("id"),
    }


def build_evidence(city: str | None, args: PeriodArgs, rows: QuerySet, stats: dict) -> dict:
    """Ciudad, filtros, conteo real, ids más recientes y rango cubierto, para citar el dato."""
    return {
        "ciudad": city,
        "filtros": {"desde": iso(args.desde), "hasta": iso(args.hasta)},
        "conteo": stats["count"],
        "ids": list(rows.values_list("id", flat=True)[:EVIDENCE_MAX_IDS]),
        "id_min": stats["id_min"],
        "id_max": stats["id_max"],
        "rango_real": {"primero": iso(stats["first"]), "ultimo": iso(stats["last"])},
    }


def no_data_result(city: str | None, args: PeriodArgs) -> dict:
    """Salida sin filas: dice qué se buscó y desde cuándo hay histórico de la ciudad."""
    return {
        "ok": True,
        "resultado": None,
        "evidencia": {
            "ciudad": city,
            "filtros": {"desde": iso(args.desde), "hasta": iso(args.hasta)},
            "conteo": 0,
            "historico_desde": iso(first_reading_at(city)) if city else None,
        },
        "aviso": "sin_datos",
    }


def consultar_clima(args: ConsultarClimaArgs) -> dict:
    """Lee el histórico guardado: filas recientes o un agregado por ciudad, con su evidencia."""
    city = stored_city_name(args.ciudad) if args.ciudad else None
    rows = readings_between(city, args.desde, args.hasta)
    stats = rows.aggregate(**range_aggregates())
    if not stats["count"]:
        return no_data_result(city, args)
    if args.modo == "filas":
        resultado = {"filas": [row_to_json(row) for row in rows.values(*ROW_FIELDS)[: args.limite]]}
    else:
        resultado = {"ciudades": city_aggregates(rows)}
    return {
        "ok": True,
        "resultado": resultado,
        "evidencia": build_evidence(city, args, rows, stats),
    }


def row_to_json(row: dict) -> dict:
    """Fila del histórico lista para JSON."""
    return {**row, "timestamp": iso(row["timestamp"])}


def city_aggregates(rows: QuerySet) -> list[dict]:
    """Conteo, promedios y rango de fechas por ciudad, en una sola consulta agrupada."""
    groups = (
        rows.order_by("city")
        .values("city")
        .annotate(
            conteo=Count("id"),
            temperatura_promedio=Avg("temperature"),
            humedad_promedio=Avg("humidity"),
            viento_promedio=Avg("wind_speed"),
            desde=Min("timestamp"),
            hasta=Max("timestamp"),
        )
    )
    return [
        {
            "ciudad": group["city"],
            "conteo": group["conteo"],
            "temperatura_promedio": round(group["temperatura_promedio"], 2),
            "humedad_promedio": round(group["humedad_promedio"], 2),
            "viento_promedio": round(group["viento_promedio"], 2),
            "desde": iso(group["desde"]),
            "hasta": iso(group["hasta"]),
        }
        for group in groups
    ]


def calcular_estadistica(args: CalcularEstadisticaArgs) -> dict:
    """Calcula avg, min y/o max de una métrica en BD y devuelve los valores con su evidencia."""
    city = stored_city_name(args.ciudad)
    rows = readings_between(city, args.desde, args.hasta)
    operations = {op: AGGREGATES[op](args.metrica) for op in args.operaciones}
    stats = rows.aggregate(**operations, **range_aggregates())
    if not stats["count"]:
        return no_data_result(city, args)
    return {
        "ok": True,
        "resultado": {
            "metrica": args.metrica,
            "unidad": UNITS[args.metrica],
            "valores": {op: round(stats[op], 2) for op in operations},
        },
        "evidencia": build_evidence(city, args, rows, stats),
    }


TOOLS: dict[str, tuple[type[BaseModel], Callable[..., dict], str]] = {
    "consultar_clima": (
        ConsultarClimaArgs,
        consultar_clima,
        "Lee el histórico de clima guardado en la base de datos. Pide una ciudad o un rango "
        "completo. modo='agregado' devuelve conteo y promedios por ciudad; modo='filas' "
        "devuelve las lecturas más recientes. Si no hay datos devuelve aviso='sin_datos' y "
        "desde cuándo hay histórico de la ciudad.",
    ),
    "calcular_estadistica": (
        CalcularEstadisticaArgs,
        calcular_estadistica,
        "Calcula en la base de datos el promedio (avg), mínimo (min) y/o máximo (max) de "
        "temperature (°C), humidity (%) o wind_speed (m/s) de una ciudad en un período. "
        "Usa esta tool para cualquier cifra: no hagas cuentas tú.",
    ),
}


def tool_schemas() -> list[dict]:
    """Definición de las tools en el formato de function calling que entiende LiteLLM."""
    return [
        {
            "type": "function",
            "function": {
                "name": name,
                "description": description,
                "parameters": args_model.model_json_schema(),
            },
        }
        for name, (args_model, _, description) in TOOLS.items()
    ]


@dataclass
class ToolResult:
    """Resultado de ejecutar una tool pedida por el LLM, listo para guardar como ToolCall."""

    arguments: dict
    output: dict
    is_error: bool
    duration_ms: int


def run_tool(name: str, raw_arguments: str) -> ToolResult:
    """Valida los argumentos que mandó el LLM y ejecuta la tool; los fallos vuelven como salida."""
    started = time.monotonic()
    arguments, output = execute(name, raw_arguments)
    return ToolResult(
        arguments=arguments,
        output=sanitize_output(output),
        is_error=not output["ok"],
        duration_ms=round((time.monotonic() - started) * 1000),
    )


def execute(name: str, raw_arguments: str) -> tuple[dict, dict]:
    """Devuelve (argumentos a guardar, salida); nunca lanza hacia el bucle del agente."""
    raw = parse_raw_arguments(raw_arguments)
    if name not in TOOLS:
        return raw, {"ok": False, "error": "tool_desconocida", "detalle": f"'{name}' no existe."}
    args_model, function, _ = TOOLS[name]
    try:
        args = args_model.model_validate(raw)
    except ValidationError as exc:
        return raw, {"ok": False, "error": "argumentos_invalidos", "detalle": summarize(exc)}
    try:
        return args.model_dump(mode="json"), function(args)
    except Exception:
        # Un bug en una tool no debe tumbar el run: el LLM recibe un error genérico.
        logger.exception("Falló la tool %s", name)
        return args.model_dump(mode="json"), {"ok": False, "error": "error_interno"}


def parse_raw_arguments(raw_arguments: str) -> dict:
    """Decodifica el JSON de argumentos del LLM; si no es un objeto, lo guarda como texto."""
    try:
        parsed = json.loads(raw_arguments or "{}")
    except json.JSONDecodeError:
        return {"_texto": raw_arguments[:MAX_TEXT_LENGTH]}
    return parsed if isinstance(parsed, dict) else {"_texto": str(parsed)[:MAX_TEXT_LENGTH]}


def summarize(exc: ValidationError) -> str:
    """Errores de pydantic en una línea legible: 'campo: mensaje; ...'."""
    parts = []
    for error in exc.errors():
        field = ".".join(str(part) for part in error["loc"])
        message = error["msg"].removeprefix("Value error, ")
        parts.append(f"{field}: {message}" if field else message)
    return "; ".join(parts)


def sanitize_output(output: dict) -> dict:
    """Deja solo las claves conocidas y trunca textos e ids antes de guardar o mandar al LLM."""
    return {key: truncate(output[key]) for key in OUTPUT_KEYS if key in output}


def truncate(value):
    """Recorta strings largos y listas de ids, recorriendo dicts y listas."""
    if isinstance(value, str):
        return value[:MAX_TEXT_LENGTH]
    if isinstance(value, dict):
        return {
            key: item[:EVIDENCE_MAX_IDS] if key == "ids" else truncate(item)
            for key, item in value.items()
        }
    if isinstance(value, list):
        return [truncate(item) for item in value]
    return value

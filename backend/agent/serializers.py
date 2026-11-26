from datetime import datetime
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from agent.models import AgentRun, Conversation, Message, ToolCall

SUMMARY_LENGTH = 120
ERROR_LABELS = {
    "argumentos_invalidos": "argumentos inválidos",
    "tool_desconocida": "herramienta no permitida",
    "error_interno": "error interno",
}


class ConversationSerializer(serializers.ModelSerializer):
    """Conversación para el selector del chat."""

    class Meta:
        model = Conversation
        fields = ["id", "title", "created_at"]
        read_only_fields = ["created_at"]


class MessageInputSerializer(serializers.Serializer):
    """Pregunta del usuario."""

    content = serializers.CharField(
        max_length=1000, trim_whitespace=True, help_text="Pregunta en lenguaje natural."
    )
    timezone = serializers.CharField(
        max_length=64,
        required=False,
        default="UTC",
        help_text="Zona IANA del navegador para interpretar hoy o ayer, p. ej. America/Bogota.",
    )

    def validate_timezone(self, value: str) -> ZoneInfo:
        """Zona horaria IANA del navegador (p. ej. America/Bogota); se rechaza si no existe."""
        try:
            return ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise serializers.ValidationError("Zona horaria desconocida.") from exc


class EvidenceSerializer(serializers.Serializer):
    """Evidencia de una respuesta: de qué ciudad, período y filas sale cada cifra."""

    ciudad = serializers.CharField()
    metrica = serializers.CharField(allow_null=True)
    desde = serializers.DateTimeField(allow_null=True)
    hasta = serializers.DateTimeField(allow_null=True)
    conteo = serializers.IntegerField(help_text="Filas usadas.")
    id_min = serializers.IntegerField(allow_null=True)
    id_max = serializers.IntegerField(allow_null=True)
    historico_desde = serializers.DateTimeField(
        allow_null=True, help_text="Primera lectura guardada de la ciudad."
    )


class ToolCallSummarySerializer(serializers.Serializer):
    """Una tool llamada en el run, resumida en una línea."""

    name = serializers.ChoiceField(choices=["consultar_clima", "calcular_estadistica"])
    arguments_summary = serializers.CharField()
    result_summary = serializers.CharField()
    is_error = serializers.BooleanField()


class RunSerializer(serializers.ModelSerializer):
    """Run resumido para la franja bajo la respuesta: estado, tools, evidencia; sin JSON crudo."""

    duration_ms = serializers.SerializerMethodField()
    tool_count = serializers.SerializerMethodField()
    evidence = serializers.SerializerMethodField()
    tool_calls = serializers.SerializerMethodField()

    class Meta:
        model = AgentRun
        fields = [
            "id",
            "reference",
            "status",
            "model",
            "duration_ms",
            "tool_count",
            "error_code",
            "suggestions",
            "evidence",
            "tool_calls",
        ]

    def get_duration_ms(self, run: AgentRun) -> int | None:
        """Duración total del run en milisegundos."""
        if not run.finished_at:
            return None
        return round((run.finished_at - run.started_at).total_seconds() * 1000)

    def get_tool_count(self, run: AgentRun) -> int:
        """Cantidad de tools llamadas (usa el prefetch, sin consulta extra)."""
        return len(run.tool_calls.all())

    @extend_schema_field(EvidenceSerializer(many=True))
    def get_evidence(self, run: AgentRun) -> list[dict]:
        """Evidencia de las tools sin error, una entrada por ciudad y período."""
        return run_evidence(run.tool_calls.all())

    @extend_schema_field(ToolCallSummarySerializer(many=True))
    def get_tool_calls(self, run: AgentRun) -> list[dict]:
        """Cada tool con argumentos y resultado en una línea corta."""
        return [
            {
                "name": call.name,
                "arguments_summary": arguments_summary(call),
                "result_summary": result_summary(call),
                "is_error": call.is_error,
            }
            for call in run.tool_calls.all()
        ]


class MessageSerializer(serializers.ModelSerializer):
    """Mensaje del chat; los del asistente traen su run embebido."""

    run = RunSerializer(read_only=True)

    class Meta:
        model = Message
        fields = ["id", "role", "content", "created_at", "run"]


def run_evidence(tool_calls) -> list[dict]:
    """Junta la evidencia de varias tools sobre la misma ciudad y período en una sola entrada."""
    merged = {}
    for call in tool_calls:
        evidence = call.output.get("evidencia")
        if call.is_error or not evidence:
            continue
        real_range = evidence.get("rango_real", {})
        desde = evidence["filtros"]["desde"] or real_range.get("primero")
        hasta = evidence["filtros"]["hasta"] or real_range.get("ultimo")
        item = merged.setdefault(
            (evidence["ciudad"], desde, hasta),
            {"ciudad": evidence["ciudad"], "metrica": None, "desde": desde, "hasta": hasta},
        )
        item.update(
            conteo=evidence["conteo"],
            id_min=evidence.get("id_min"),
            id_max=evidence.get("id_max"),
            historico_desde=evidence.get("historico_desde"),
        )
        if call.name == "calcular_estadistica":
            item["metrica"] = call.arguments["metrica"]
    return list(merged.values())


def arguments_summary(call: ToolCall) -> str:
    """Argumentos en una línea, p. ej. 'ciudad=Bogota · 17/11–24/11' o 'temperature · avg, min'."""
    args = call.arguments
    if call.is_error:
        parts = [f"{key}={value}" for key, value in args.items()]
    elif call.name == "calcular_estadistica":
        parts = [args["ciudad"], args["metrica"], ", ".join(args["operaciones"]), period(args)]
    else:
        parts = [f"ciudad={args['ciudad']}" if args["ciudad"] else "", period(args)]
        if args["modo"] == "filas":
            parts.append(f"filas (máx. {args['limite']})")
    return shorten(" · ".join(part for part in parts if part))


def result_summary(call: ToolCall) -> str:
    """Resultado en una línea, p. ej. '1.008 filas' o '13,6 · 8,9 · 19,7 (n = 1.008)'."""
    output = call.output
    if not output["ok"]:
        label = ERROR_LABELS.get(output["error"], output["error"])
        return shorten(f"{label} · {output['detalle']}" if output.get("detalle") else label)
    count = output["evidencia"]["conteo"]
    if output.get("resultado") and "valores" in output["resultado"]:
        values = " · ".join(
            format_decimal(value) for value in output["resultado"]["valores"].values()
        )
        return shorten(f"{values} (n = {format_integer(count)})")
    return f"{format_integer(count)} filas"


def period(args: dict) -> str:
    """Período de los argumentos como '17/11–24/11', 'desde 17/11' o vacío."""
    desde, hasta = short_date(args.get("desde")), short_date(args.get("hasta"))
    if desde and hasta:
        return f"{desde}–{hasta}"
    if desde:
        return f"desde {desde}"
    if hasta:
        return f"hasta {hasta}"
    return ""


def short_date(value: str | None) -> str:
    """'2026-11-17T00:00:00Z' → '17/11'."""
    return datetime.fromisoformat(value).strftime("%d/%m") if value else ""


def format_decimal(value: float) -> str:
    """Número con un decimal y coma decimal, como lo lee el usuario: 13,6."""
    return f"{value:,.1f}".replace(",", " ").replace(".", ",").replace(" ", ".")


def format_integer(value: int) -> str:
    """Entero con punto de miles: 1.008."""
    return f"{value:,}".replace(",", ".")


def shorten(text: str) -> str:
    """Recorta el texto al largo máximo de un resumen."""
    return text if len(text) <= SUMMARY_LENGTH else text[: SUMMARY_LENGTH - 1] + "…"

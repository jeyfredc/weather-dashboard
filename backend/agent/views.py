from drf_spectacular.utils import (
    OpenApiResponse,
    extend_schema,
    extend_schema_view,
    inline_serializer,
)
from rest_framework import serializers, status
from rest_framework.generics import ListCreateAPIView, get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from agent.models import Conversation, Message
from agent.runner import run_agent
from agent.serializers import (
    ConversationSerializer,
    MessageInputSerializer,
    MessageSerializer,
    RunSerializer,
)
from config.openapi import INVALID_PARAMS, error_response

LLM_ERROR_STATUS = {
    "llm_no_configurado": status.HTTP_503_SERVICE_UNAVAILABLE,
    "llm_timeout": status.HTTP_504_GATEWAY_TIMEOUT,
    "llm_rate_limit": status.HTTP_429_TOO_MANY_REQUESTS,
    "llm_error": status.HTTP_502_BAD_GATEWAY,
}
LLM_ERROR_DETAIL = "El asistente no está disponible en este momento. Tu pregunta quedó guardada."
MAX_CONVERSATIONS = 50

CONVERSATION_NOT_FOUND = error_response("La conversación no existe (`code: not_found`).")
LLM_ERROR = OpenApiResponse(
    inline_serializer(
        "AgentLlmError",
        {
            "detail": serializers.CharField(),
            "code": serializers.ChoiceField(choices=list(LLM_ERROR_STATUS)),
            "run_reference": serializers.CharField(help_text="Referencia del run en el log."),
        },
    ),
    description="El LLM no respondió; la pregunta queda guardada.",
)


@extend_schema_view(
    get=extend_schema(tags=["agente"], summary="Conversaciones más recientes (máx. 50)"),
    post=extend_schema(
        tags=["agente"],
        summary="Crea una conversación",
        responses={201: ConversationSerializer, 400: INVALID_PARAMS},
    ),
)
class ConversationListView(ListCreateAPIView):
    """Lista las conversaciones más recientes o crea una nueva."""

    serializer_class = ConversationSerializer
    pagination_class = None

    def get_queryset(self):
        return Conversation.objects.all()[:MAX_CONVERSATIONS]


class ConversationMessagesView(APIView):
    """Mensajes de una conversación con su run embebido; POST pregunta y ejecuta el agente."""

    @extend_schema(
        tags=["agente"],
        summary="Mensajes de una conversación",
        description="Cada respuesta del asistente trae su run: estado, tools usadas y evidencia.",
        responses={200: MessageSerializer(many=True), 404: CONVERSATION_NOT_FOUND},
    )
    def get(self, request, pk: int):
        conversation = get_object_or_404(Conversation, pk=pk)
        messages = conversation.messages.select_related("run").prefetch_related("run__tool_calls")
        return Response(MessageSerializer(messages, many=True).data)

    @extend_schema(
        tags=["agente"],
        summary="Pregunta al agente",
        description=(
            "Guarda la pregunta y ejecuta el agente, que consulta el histórico con dos tools "
            "(`consultar_clima`, `calcular_estadistica`). Sin datos, el agente se abstiene."
        ),
        request=MessageInputSerializer,
        responses={
            201: inline_serializer(
                "AgentAnswer", {"message": MessageSerializer(), "run": RunSerializer()}
            ),
            400: INVALID_PARAMS,
            404: CONVERSATION_NOT_FOUND,
            429: LLM_ERROR,
            502: LLM_ERROR,
            503: LLM_ERROR,
            504: LLM_ERROR,
        },
    )
    def post(self, request, pk: int):
        conversation = get_object_or_404(Conversation, pk=pk)
        params = MessageInputSerializer(data=request.data)
        params.is_valid(raise_exception=True)
        run = run_agent(
            conversation, params.validated_data["content"], params.validated_data["timezone"]
        )
        if run.error_code in LLM_ERROR_STATUS:
            return Response(
                {
                    "detail": LLM_ERROR_DETAIL,
                    "code": run.error_code,
                    "run_reference": run.reference,
                },
                status=LLM_ERROR_STATUS[run.error_code],
            )
        message = (
            Message.objects.select_related("run").prefetch_related("run__tool_calls").get(run=run)
        )
        return Response(
            {"message": MessageSerializer(message).data, "run": RunSerializer(message.run).data},
            status=status.HTTP_201_CREATED,
        )

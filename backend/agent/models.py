import secrets

from django.db import models


def new_run_reference() -> str:
    """Código corto del run que ve el usuario y que aparece en el log, p. ej. run_7c21."""
    return f"run_{secrets.token_hex(2)}"


class Conversation(models.Model):
    """Hilo de chat con el agente."""

    title = models.CharField(max_length=120, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return self.title or f"Conversación {self.pk}"


class AgentRun(models.Model):
    """Una ejecución del agente para responder un mensaje del usuario."""

    class Status(models.TextChoices):
        SUCCEEDED = "succeeded"
        ABSTAINED = "abstained"
        NEEDS_CLARIFICATION = "needs_clarification"
        FAILED = "failed"

    conversation = models.ForeignKey(Conversation, related_name="runs", on_delete=models.CASCADE)
    reference = models.CharField(max_length=12, default=new_run_reference, db_index=True)
    model = models.CharField(max_length=100, help_text="Valor de LLM_MODEL usado")
    status = models.CharField(max_length=24, choices=Status.choices)
    error_code = models.CharField(max_length=40, blank=True)
    suggestions = models.JSONField(default=list, blank=True, help_text="Ciudades con datos")
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True)
    prompt_tokens = models.PositiveIntegerField(null=True)
    completion_tokens = models.PositiveIntegerField(null=True)

    def __str__(self) -> str:
        return f"{self.reference} {self.status}"


class Message(models.Model):
    """Mensaje visible del chat (usuario o asistente)."""

    class Role(models.TextChoices):
        USER = "user"
        ASSISTANT = "assistant"

    conversation = models.ForeignKey(
        Conversation, related_name="messages", on_delete=models.CASCADE
    )
    role = models.CharField(max_length=10, choices=Role.choices)
    content = models.TextField()
    run = models.OneToOneField(
        AgentRun, related_name="message", null=True, blank=True, on_delete=models.SET_NULL
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self) -> str:
        return f"{self.role}: {self.content[:40]}"


class ToolCall(models.Model):
    """Invocación de una tool dentro de un run, con sus argumentos y salida saneada."""

    run = models.ForeignKey(AgentRun, related_name="tool_calls", on_delete=models.CASCADE)
    name = models.CharField(max_length=40)
    arguments = models.JSONField(help_text="Args validados, o crudos si no pasaron la validación")
    output = models.JSONField(help_text="Salida saneada y truncada")
    is_error = models.BooleanField(default=False)
    duration_ms = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self) -> str:
        return f"{self.name} ({'error' if self.is_error else 'ok'})"

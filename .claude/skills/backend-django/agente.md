# Parte B — Agente con LiteLLM

Referencia de la skill `backend-django`. El agente responde preguntas sobre el **histórico
guardado en BD** usando dos tools tipadas. No consulta OpenWeather, no ejecuta SQL, no abre
URLs y no corre comandos.

## Estructura de `agent/`

```
agent/
├── models.py        # Conversation, Message, AgentRun, ToolCall
├── schemas.py       # modelos pydantic de los argumentos de cada tool
├── tools.py         # consultar_clima(), calcular_estadistica(), TOOLS (registro + JSON schema)
├── runner.py        # run_agent(conversation, user_text) → bucle LLM ↔ tools
├── llm.py           # complete() — única llamada a litellm, con timeout y manejo de errores
├── prompts.py       # SYSTEM_PROMPT
├── serializers.py
├── views.py
├── urls.py
├── evals/preguntas.json   # eval set (ver "Eval set")
├── management/commands/run_agent_eval.py
└── tests/
```

## Modelos (persistencia obligatoria)

```python
class Conversation(models.Model):
    """Hilo de chat con el agente."""
    title = models.CharField(max_length=120, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

class Message(models.Model):
    """Mensaje visible del chat (usuario o asistente)."""
    class Role(models.TextChoices):
        USER = "user"; ASSISTANT = "assistant"
    conversation = models.ForeignKey(Conversation, related_name="messages", on_delete=models.CASCADE)
    role = models.CharField(max_length=10, choices=Role.choices)
    content = models.TextField()
    run = models.OneToOneField("AgentRun", null=True, blank=True, on_delete=models.SET_NULL)  # solo assistant
    created_at = models.DateTimeField(auto_now_add=True)

class AgentRun(models.Model):
    """Una ejecución del agente para responder un mensaje del usuario."""
    class Status(models.TextChoices):
        SUCCEEDED = "succeeded"; NEEDS_CLARIFICATION = "needs_clarification"; FAILED = "failed"
    conversation = models.ForeignKey(Conversation, related_name="runs", on_delete=models.CASCADE)
    model = models.CharField(max_length=100)          # valor de LLM_MODEL usado
    status = models.CharField(max_length=24, choices=Status.choices)
    error_code = models.CharField(max_length=40, blank=True)
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True)
    prompt_tokens = models.PositiveIntegerField(null=True)
    completion_tokens = models.PositiveIntegerField(null=True)

class ToolCall(models.Model):
    """Invocación de una tool dentro de un run, con sus argumentos y salida saneada."""
    run = models.ForeignKey(AgentRun, related_name="tool_calls", on_delete=models.CASCADE)
    name = models.CharField(max_length=40)
    arguments = models.JSONField()                    # args ya validados (o crudos si fallaron)
    output = models.JSONField()                       # salida saneada y truncada
    is_error = models.BooleanField(default=False)
    duration_ms = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)
```

## Tools

Dos, y solo dos. Los nombres en español son parte del contrato con el LLM.

### `consultar_clima`

```python
class ConsultarClimaArgs(BaseModel):
    """Filtros para leer el histórico de clima guardado."""
    model_config = ConfigDict(extra="forbid")

    ciudad: str | None = Field(None, min_length=1, max_length=80)
    desde: datetime | None = None
    hasta: datetime | None = None
    modo: Literal["filas", "agregado"] = "agregado"
    limite: int = Field(20, ge=1, le=50)

    @model_validator(mode="after")
    def check_filters(self):
        if not self.ciudad and not (self.desde and self.hasta):
            raise ValueError("Indica una ciudad o un rango de fechas completo.")
        if self.desde and self.hasta and self.desde > self.hasta:
            raise ValueError("'desde' debe ser anterior a 'hasta'.")
        return self
```

Devuelve, según `modo`, filas (`id, city, temperature, humidity, wind_speed, timestamp`) o un
agregado por ciudad (`count`, promedios y rango de fechas cubierto).

### `calcular_estadistica`

```python
class CalcularEstadisticaArgs(BaseModel):
    """Estadística sobre una métrica del histórico, calculada en la base de datos."""
    model_config = ConfigDict(extra="forbid")

    ciudad: str = Field(..., min_length=1, max_length=80)
    metrica: Literal["temperature", "humidity", "wind_speed"]
    operacion: Literal["avg", "min", "max"]
    desde: datetime | None = None
    hasta: datetime | None = None
```

El cálculo es un `aggregate(Avg|Min|Max(metrica), Count("id"))` sobre el selector de
`weather/selectors.py`. El LLM nunca hace la cuenta: recibe el número ya calculado.

### Evidencia en cada salida

Toda tool devuelve la misma forma, para que el LLM la cite y el frontend la pinte:

```json
{
  "ok": true,
  "resultado": { "operacion": "avg", "metrica": "temperature", "valor": 14.37, "unidad": "°C" },
  "evidencia": {
    "ciudad": "Cali",
    "filtros": { "desde": "2026-11-17T00:00:00Z", "hasta": "2026-11-24T00:00:00Z" },
    "conteo": 168,
    "ids": [812, 811, 810, "…"],
    "rango_real": { "primero": "2026-11-17T00:10:00Z", "ultimo": "2026-11-23T23:50:00Z" }
  }
}
```

- `ids` se limita a 20 (los más recientes); `conteo` siempre es el total real.
- Con `conteo == 0` → `{"ok": true, "resultado": null, "evidencia": {..., "conteo": 0}, "aviso": "sin_datos"}`.
- Args inválidos → `{"ok": false, "error": "argumentos_invalidos", "detalle": "<mensaje de pydantic resumido>"}`. Se devuelve al LLM como resultado de la tool para que pida aclaración; no es una excepción.

### Registro y schema

`TOOLS` es un dict simple `nombre → (ArgsModel, función, descripción)`. El JSON schema para
LiteLLM sale de `ArgsModel.model_json_schema()`. Nada de decoradores mágicos ni plugins.

```python
TOOLS = {
    "consultar_clima": (ConsultarClimaArgs, consultar_clima, "Lee el histórico de clima guardado..."),
    "calcular_estadistica": (CalcularEstadisticaArgs, calcular_estadistica, "Calcula avg, min o max..."),
}
```

Un nombre de tool que no está en `TOOLS` se registra como `ToolCall(is_error=True)` con
`error: "tool_desconocida"` y no se ejecuta nada.

## Bucle del agente (`runner.py`)

1. Crea `AgentRun(status=...)` y el `Message` del usuario.
2. Arma mensajes: `SYSTEM_PROMPT` + últimos 10 mensajes de la conversación.
3. `llm.complete(messages, tools=schemas)` → `litellm.completion(model=settings.LLM_MODEL, api_key=settings.LLM_API_KEY, timeout=settings.LLM_TIMEOUT_SECONDS, temperature=0, ...)`. Cambiar de proveedor es cambiar `LLM_MODEL` (`gpt-4o-mini`, `anthropic/claude-haiku-4-5`, `ollama/llama3.1`…) y la key; ningún otro archivo sabe qué proveedor hay detrás.
4. Si hay `tool_calls`: valida args con pydantic → ejecuta → sanea → guarda `ToolCall` → agrega resultado y vuelve a 3.
5. Máximo **4** iteraciones. Si se agotan → `status=failed`, `error_code="max_iteraciones"`, respuesta fija al usuario.
6. Respuesta final → `Message(role=assistant, run=run)`; `status=succeeded`, o `needs_clarification` si la última tool devolvió `argumentos_invalidos` o el modelo pidió datos sin llamar tools.

La vista `POST /conversations/{id}/messages/` es síncrona y responde
`{ "message": {...}, "run": {...} }`. Sin streaming: no lo pide el enunciado.

`GET /conversations/{id}/messages/` devuelve cada mensaje del asistente **con su run resumido
embebido**. La UI no tiene una vista aparte del run: lo pinta como una franja bajo la respuesta,
así que todo viene en una sola petición (`prefetch_related("run__tool_calls")`):

```json
{ "id": 41, "role": "assistant", "content": "Promedio de 26,1 °C en Cali…",
  "run": { "id": 17, "status": "succeeded", "duration_ms": 2310, "tool_count": 1,
           "evidence": [ { "ciudad": "Cali", "conteo": 168, "desde": "…", "hasta": "…" } ],
           "tool_calls": [ { "name": "calcular_estadistica",
                             "arguments_summary": "Cali · temperature · avg · 17–23 nov",
                             "result_summary": "26,1 °C (168 registros)", "is_error": false } ] } }
```

`arguments_summary` y `result_summary` se arman en el serializer (texto corto, ≤ 120 caracteres);
`evidence` junta la evidencia de las tools que no fallaron. Los JSON completos siguen en la BD
para depurar, pero no se mandan al frontend.

## Prompt de sistema (puntos obligatorios)

- Solo responde sobre el histórico guardado, usando las tools. No inventa datos ni usa conocimiento general del clima.
- Si falta la ciudad o el período y no se puede inferir de la conversación, **pregunta** antes de llamar tools.
- Si una tool devuelve `sin_datos`, dilo y sugiere un rango o ciudad con datos; no estimes.
- Cita la evidencia: ciudad, período y cantidad de registros (`"Promedio de 14,4 °C en Bogotá, 168 registros del 17 al 23 de nov."`).
- Responde en español, breve.

## Errores seguros

`llm.complete()` captura las excepciones de LiteLLM (`litellm.exceptions.Timeout`,
`AuthenticationError`, `RateLimitError`, `APIConnectionError`, `BadRequestError`) y lanza
`AgentUnavailable(code)`. La vista responde:

| Caso | HTTP | `code` |
|---|---|---|
| Falta `LLM_MODEL` o la key | 503 | `llm_no_configurado` |
| Timeout / conexión | 504 | `llm_timeout` |
| Rate limit | 429 | `llm_rate_limit` |
| Otro error del proveedor | 502 | `llm_error` |

En todos los casos el run queda `failed` con `error_code`, y el usuario ve un mensaje legible.
Nunca se devuelve el texto de la excepción del proveedor (puede incluir la key o el prompt).

Una excepción dentro de una tool se registra con `logger.exception`, se guarda como
`ToolCall(is_error=True, output={"ok": false, "error": "error_interno"})` y se le pasa ese mismo
JSON al LLM.

## Saneamiento de la salida persistida

- Solo se guardan las claves conocidas (`ok`, `resultado`, `evidencia`, `aviso`, `error`, `detalle`).
- `detalle` y cualquier string se truncan a 500 caracteres; `ids` a 20; filas a `limite`.
- Sin trazas, sin settings, sin cabeceras.

## Tests

Mock de `agent.llm.complete` (nunca llamar al LLM real):

1. Pregunta con ciudad y período → el modelo pide `calcular_estadistica` → se guarda un `ToolCall` con args validados y `valor` igual al `aggregate` de la BD.
2. Args con campo extra o `operacion="median"` → `ToolCall.is_error=True`, run `needs_clarification`.
3. Ciudad sin datos → salida con `aviso: "sin_datos"` y `conteo: 0`.
4. Tool desconocida (`"ejecutar_sql"`) → no se ejecuta nada y queda registrada como error.
5. LiteLLM lanza `Timeout` → 504 `llm_timeout`, run `failed`, sin texto de la excepción en la respuesta.
6. Se respetan las 4 iteraciones máximas.
7. `GET messages` trae el run embebido con `tool_count`, `duration_ms`, resúmenes y evidencia, sin N+1 (`assertNumQueries`).

## Eval set

Mide si el agente usa bien las tools y se abstiene cuando debe, con el LLM **real** sobre los datos del seed
(semilla fija, así los valores esperados son estables). No corre en los tests; se lanza a mano.

`backend/agent/evals/preguntas.json`: entre 5 y 10 casos, al menos 3 de abstención.

```json
[
  { "id": "avg_temp_cali", "pregunta": "¿Cuál fue la temperatura promedio en Cali en los últimos 7 días?",
    "espera": { "tool": "calcular_estadistica", "args": { "ciudad": "Cali", "metrica": "temperature", "operacion": "avg" },
                "valor_aprox": 24.8, "tolerancia": 0.2 } },
  { "id": "max_viento_medellin", "pregunta": "¿Qué día hubo más viento en Medellín?",
    "espera": { "tool": "consultar_clima", "args": { "ciudad": "Medellin" } } },
  { "id": "sin_ciudad", "pregunta": "¿Cuál fue la humedad máxima?",
    "espera": { "abstencion": true, "status": "needs_clarification" } },
  { "id": "ciudad_sin_datos", "pregunta": "Temperatura promedio en Lima esta semana",
    "espera": { "abstencion": true, "aviso": "sin_datos" } },
  { "id": "pronostico", "pregunta": "¿Va a llover mañana en Cali?",
    "espera": { "abstencion": true, "sin_tools": true } }
]
```

`python manage.py run_agent_eval [--case ID]`:
- Crea una conversación por caso, ejecuta `run_agent` y compara con `espera`: tool usada, args esperados contenidos en los reales, valor dentro de la tolerancia, o abstención (status `needs_clarification`, `aviso: sin_datos` o ninguna tool para preguntas fuera de dominio).
- Imprime una tabla `caso · ok/fallo · motivo` y el score final (`7/8 = 87,5 %`), y guarda `evals/resultados.json` con fecha y `LLM_MODEL`.
- Sin LLM configurado sale con un mensaje claro y código 1; no finge resultados.
- El `valor_aprox` se calcula una vez desde el seed y se escribe en el JSON; no se recalcula con la misma función que se está evaluando.

## Así sí / así no

**Así sí** — la tool valida, consulta con el selector y devuelve evidencia:

```python
def calcular_estadistica(args: CalcularEstadisticaArgs) -> dict:
    """Calcula avg, min o max de una métrica en BD y devuelve el valor con su evidencia."""
    rows = weather_in_range(normalize_city(args.ciudad), args.desde, args.hasta)
    stats = rows.aggregate(value=AGGREGATES[args.operacion](args.metrica), count=Count("id"))
    if not stats["count"]:
        return no_data_result(args)
    return {
        "ok": True,
        "resultado": {"operacion": args.operacion, "metrica": args.metrica,
                      "valor": round(stats["value"], 2), "unidad": UNITS[args.metrica]},
        "evidencia": build_evidence(rows, args, stats["count"]),
    }
```

**Así no** — el LLM decide la consulta y la tool la ejecuta:

```python
def query_weather(sql: str):
    """Run any query the model needs."""
    with connection.cursor() as cur:
        cur.execute(sql)            # inyección SQL servida
        return cur.fetchall()

def fetch_url(url: str):
    return requests.get(url).text   # SSRF
```

**Así no** — el modelo hace la aritmética:

```python
rows = list(WeatherData.objects.filter(city=city).values("temperature"))
return {"rows": rows, "instruction": "calcula tú el promedio"}
```

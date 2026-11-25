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
        SUCCEEDED = "succeeded"; ABSTAINED = "abstained"
        NEEDS_CLARIFICATION = "needs_clarification"; FAILED = "failed"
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
    operaciones: list[Literal["avg", "min", "max"]] = Field(..., min_length=1, max_length=3)
    desde: datetime | None = None
    hasta: datetime | None = None
```

Una sola llamada puede pedir varias operaciones ("promedio, mínima y máxima"), como en el
prototipo: `calcular_estadistica temperature · avg, min, max → 13,6 · 8,9 · 19,7 (n = 1.008)`.
`resultado` es entonces `{"metrica": ..., "unidad": ..., "valores": {"avg": 13.6, "min": 8.9, "max": 19.7}}`.

El cálculo es un `aggregate(Avg|Min|Max(metrica), Count("id"))` sobre el selector de
`weather/selectors.py`. El LLM nunca hace la cuenta: recibe el número ya calculado.

### Evidencia en cada salida

Toda tool devuelve la misma forma, para que el LLM la cite y el frontend la pinte:

```json
{
  "ok": true,
  "resultado": { "metrica": "temperature", "unidad": "°C", "valores": { "avg": 14.37, "min": 8.9, "max": 19.7 } },
  "evidencia": {
    "ciudad": "Bogota",
    "filtros": { "desde": "2026-11-17T00:00:00Z", "hasta": "2026-11-24T00:00:00Z" },
    "conteo": 168,
    "ids": [812, 811, 810, "…"],
    "rango_real": { "primero": "2026-11-17T00:10:00Z", "ultimo": "2026-11-23T23:50:00Z" }
  }
}
```

- `ids` se limita a 20 (los más recientes); `conteo` siempre es el total real.
- Con `conteo == 0` → `{"ok": true, "resultado": null, "evidencia": {..., "conteo": 0, "historico_desde": "2026-11-02T00:00:00Z"}, "aviso": "sin_datos"}`. `historico_desde` es la primera lectura de esa ciudad (o `null`), para que el agente diga "el histórico de Medellín empieza el 2 de noviembre" como en el prototipo.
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
6. Respuesta final → `Message(role=assistant, run=run)` y el status según la tabla:

| Status | Cuándo | UI (prototipo) |
|---|---|---|
| `succeeded` | Hubo tools con datos y respuesta | "Run completado" verde |
| `abstained` | Alguna tool devolvió `aviso: sin_datos` y no hubo cifra | "Se abstuvo" ámbar |
| `needs_clarification` | El modelo respondió pidiendo datos **sin llamar ninguna tool** | "Necesita aclaración" violeta |
| `failed` | `argumentos_invalidos`, `tool_desconocida`, `max_iteraciones` o error del LLM (`error_code`) | "Error" / "Error de herramienta" rojo |

Con `argumentos_invalidos` el LLM igual recibe el error y redacta la corrección sugerida
("¿Quisiste decir del 10 al 24 de noviembre?"); el run queda `failed` con ese `error_code`.

Para `needs_clarification`, el run incluye `suggestions`: hasta 4 ciudades con datos en BD
(`WeatherData.objects.values_list("city").distinct()`), que la UI pinta como opciones rápidas.
El backend las calcula; el LLM no las inventa.

La vista `POST /conversations/{id}/messages/` es síncrona y responde
`{ "message": {...}, "run": {...} }`. Sin streaming: no lo pide el enunciado.

`GET /conversations/{id}/messages/` devuelve cada mensaje del asistente **con su run resumido
embebido**. La UI no tiene una vista aparte del run: lo pinta como una franja bajo la respuesta,
así que todo viene en una sola petición (`prefetch_related("run__tool_calls")`):

```json
{ "id": 41, "role": "assistant", "content": "Del 17 al 24 de noviembre, el promedio en Bogotá fue 13,6 °C…",
  "run": { "id": 17, "reference": "run_7c21", "status": "succeeded", "model": "gemini/gemini-2.0-flash",
           "duration_ms": 2310, "tool_count": 2, "error_code": "", "suggestions": [],
           "evidence": [ { "ciudad": "Bogota", "metrica": "temperature", "conteo": 1008,
                           "desde": "…", "hasta": "…", "id_min": 241, "id_max": 1247 } ],
           "tool_calls": [ { "name": "consultar_clima", "arguments_summary": "ciudad=Bogotá · 17/11–24/11",
                             "result_summary": "1.008 filas", "is_error": false },
                           { "name": "calcular_estadistica", "arguments_summary": "temperature · avg, min, max",
                             "result_summary": "13,6 · 8,9 · 19,7 (n = 1.008)", "is_error": false } ] } }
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

En todos los casos el run queda `failed` con `error_code`, el mensaje del usuario **queda
guardado** (se crea antes de llamar al LLM) y el cuerpo del error incluye `run_reference`
(`"run_" + 4 hex`, también en el log) para que la UI muestre "ref. run_7c21" y el botón
Reintentar, que reenvía la misma pregunta. Nunca se devuelve el texto de la excepción del
proveedor (puede incluir la key o el prompt). `model` sí se muestra (HU-18), la key nunca.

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
2. Args con campo extra, `operaciones=["median"]` o `hasta < desde` → `ToolCall.is_error=True`, run `failed` con `error_code="argumentos_invalidos"`.
3. Ciudad sin datos → salida con `aviso: "sin_datos"`, `conteo: 0` y `historico_desde`; run `abstained`.
3b. El modelo pide aclaración sin tools → run `needs_clarification` con `suggestions` de ciudades en BD.
4. Tool desconocida (`"ejecutar_sql"`) → no se ejecuta nada y queda registrada como error.
5. LiteLLM lanza `Timeout` → 504 `llm_timeout`, run `failed`, sin texto de la excepción en la respuesta.
6. Se respetan las 4 iteraciones máximas.
7. `GET messages` trae el run embebido con `tool_count`, `duration_ms`, resúmenes y evidencia, sin N+1 (`assertNumQueries`).

## Eval set

Mide si el agente usa bien las tools y se abstiene cuando debe, con el LLM **real** sobre las lecturas reales
guardadas en BD (no hay seed, así que los valores cambian con el tiempo). No corre en los tests; se lanza a mano.

`backend/agent/evals/preguntas.json`: entre 5 y 10 casos, al menos 3 de abstención.

```json
[
  { "id": "avg_temp_bogota", "pregunta": "¿Cuál fue la temperatura promedio en Bogotá en los últimos 7 días?",
    "espera": { "tool": "calcular_estadistica", "args": { "ciudad": "Bogota", "metrica": "temperature", "operaciones": ["avg"] },
                "comparar_con_bd": true, "tolerancia": 0.2 } },
  { "id": "rango_temp_bogota", "pregunta": "Dame promedio, mínima y máxima de temperatura en Bogotá esta semana",
    "espera": { "tool": "calcular_estadistica", "args": { "operaciones": ["avg", "min", "max"] } } },
  { "id": "max_viento_medellin", "pregunta": "¿Cuál fue el viento máximo en Medellín ayer?",
    "espera": { "tool": "calcular_estadistica", "args": { "ciudad": "Medellin", "metrica": "wind_speed", "operaciones": ["max"] } } },
  { "id": "sin_ciudad", "pregunta": "¿Cuál fue el máximo?",
    "espera": { "status": "needs_clarification", "sin_tools": true } },
  { "id": "rango_sin_datos", "pregunta": "Promedio de Medellín del 1 al 5 de octubre",
    "espera": { "status": "abstained", "aviso": "sin_datos" } },
  { "id": "fechas_invertidas", "pregunta": "Promedio de Bogotá del 24 al 10 de noviembre",
    "espera": { "status": "failed", "error_code": "argumentos_invalidos" } },
  { "id": "pronostico", "pregunta": "¿Va a llover mañana en Bogotá?",
    "espera": { "abstencion": true, "sin_tools": true } }
]
```

Los casos salen de los ejemplos del prototipo (`docs/prototipo-estados.md`). En
`fechas_invertidas`, el modelo puede corregir las fechas por su cuenta sin llamar mal la tool;
el script acepta también `succeeded` si los args usados son del 10 al 24.

`python manage.py run_agent_eval [--case ID]`:
- Crea una conversación por caso, ejecuta `run_agent` y compara con `espera`: tool usada, args esperados contenidos en los reales, valores dentro de la tolerancia, status y `error_code`, o abstención (`abstained`, `needs_clarification` o ninguna tool para preguntas fuera de dominio).
- Imprime una tabla `caso · ok/fallo · motivo` y el score final (`7/8 = 87,5 %`), y guarda `evals/resultados.json` con fecha y `LLM_MODEL`.
- Sin LLM configurado sale con un mensaje claro y código 1; no finge resultados.
- Con `comparar_con_bd`, el script calcula el valor esperado al momento del eval con un `aggregate` directo del ORM sobre `WeatherData` (no con la tool que se evalúa) y lo compara con la tolerancia. Si la ciudad no tiene filas en el rango, el caso se marca `omitido`, no `fallo`.
- Antes de correr el eval, las ciudades de los casos deben tener lecturas reales (consultarlas en el dashboard o con Celery). El README lo dice.

## Así sí / así no

**Así sí** — la tool valida, consulta con el selector y devuelve evidencia:

```python
def calcular_estadistica(args: CalcularEstadisticaArgs) -> dict:
    """Calcula avg, min y/o max de una métrica en BD y devuelve los valores con su evidencia."""
    rows = weather_in_range(normalize_city(args.ciudad), args.desde, args.hasta)
    aggregates = {op: AGGREGATES[op](args.metrica) for op in args.operaciones}
    stats = rows.aggregate(**aggregates, count=Count("id"))
    count = stats.pop("count")
    if not count:
        return no_data_result(args)
    return {
        "ok": True,
        "resultado": {"metrica": args.metrica, "unidad": UNITS[args.metrica],
                      "valores": {op: round(value, 2) for op, value in stats.items()}},
        "evidencia": build_evidence(rows, args, count),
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

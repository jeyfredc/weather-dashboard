# Historias de usuario

Fuente: prototipo en Claude Design, *Weather Dashboard + Agente — Prototipo*
(https://claude.ai/artifact/7phE7dkNHT5UuFtiopkn74), página "Historias y user flow".
Si cambias el prototipo, actualiza este archivo.

Alcance mínimo completo: un dashboard que compara el clima de dos ciudades cualesquiera, con
tiempo real, histórico paginado, CSV y fallback a base de datos (Parte A), y un chat pequeño en un
panel sobre el dashboard donde un agente responde solo con datos guardados mediante dos
herramientas tipadas (Parte B). Cierran el documento las historias de entrega que pide la evaluación.

## Flujo del sistema que la UI hace visible

React + Vite (Ant Design) → Django + DRF (API REST) → Redis (cache por ciudad, TTL 10 min) →
PostgreSQL (WeatherData) → OpenWeather (API externa) · Django Channels (WebSocket al insertar) ·
LiteLLM (modelo en `LLM_MODEL`).

En la interfaz: cada tarjeta muestra su **origen** (cache Redis, API, primera consulta o BD), la
barra muestra el **estado del WebSocket**, el banner de **fallback** aparece por ciudad si
OpenWeather falla, y cada respuesta del agente lleva su **run** con las tools usadas, sin secretos.
TTL y rutas son de referencia: se fijan y documentan en el README.

---

## Parte A · Dashboard

Obligatorio · rol: usuario que compara el clima de dos ciudades.

### HU-01 · Elegir cualquier par de ciudades
Como usuario quiero elegir la ciudad A y la ciudad B, por ejemplo Cali y Medellín, para compararlas.
- La ciudad elegida en un selector queda deshabilitada en el otro; botón para intercambiarlas.
- Al cambiar, solo se recarga lo que depende de las ciudades, con skeletons; la tabla mantiene sus filas atenuadas mientras carga.
- El backend resuelve por ciudad: cache Redis vigente → si no, OpenWeather → guarda en BD y en cache → emite evento WS.
- El filtro de la tabla vuelve a "Ambas" y el CSV usa las ciudades nuevas.

`GET /dashboard-data/?cities=Cali,Medellín` · Fase 2 (back) y 4 (front)

### HU-02 · Primera consulta de una ciudad sin histórico
Como usuario quiero ver una ciudad aunque nunca se haya consultado, y entender por qué aún no tiene serie.
- Se muestran los valores actuales con origen "API · primera consulta".
- Aviso: "Cali se consultó por primera vez; su histórico empieza hoy 10:44".
- La serie muestra solo el punto actual y una nota; la tabla, 1 registro.

`source: first_fetch` · Fase 2 y 4

### HU-03 · Ver tarjetas de clima actual
Como usuario quiero ver temperatura, humedad y viento de cada ciudad para compararlas de un vistazo.
- Tres valores por ciudad con unidad (°C, %, m/s), hora de lectura y origen.
- El color va con la posición (A azul, B naranja), no con la ciudad, y es el mismo en tarjetas, gráficos y tabla.
- Etiqueta Nuevo cuando la lectura llegó por WebSocket.

`GET /dashboard-data/` · Fase 4

### HU-04 · Comparar en gráficos
Como usuario quiero ver la evolución de 24 h y la comparación actual entre las dos ciudades.
- Serie temporal con selector de métrica; la ciudad B en línea discontinua.
- Barras por métrica, cada una con su escala.
- Huecos de datos visibles: tramo sombreado si una ciudad está en fallback.

`GET /dashboard-data/` · Fase 4

### HU-05 · Consultar el histórico
Como usuario quiero revisar las lecturas guardadas, filtrarlas por ciudad y navegar por páginas.
- Filtro Ambas / ciudad A / ciudad B.
- Paginación del backend: total, página actual, anterior/siguiente deshabilitados cuando no aplican.
- La tabla siempre lee de PostgreSQL, así que funciona aunque falle la API externa.

`GET /weather/?cities=&page=` · Fase 2 y 5

### HU-06 · Recibir datos en tiempo real
Como usuario quiero que el dashboard se actualice solo cuando se guardan lecturas nuevas.
- Indicador: En vivo, Reconectando (con intento y espera), Sin tiempo real.
- Aviso "N lecturas nuevas" y etiqueta Nuevo en tarjetas y filas.
- Reconexión automática con espera creciente (bonus de reconexión robusta).

`WS /ws/weather/` · Fase 3 y 5

### HU-07 · Exportar a CSV
Como usuario quiero descargar el histórico en CSV.
- Exporta las ciudades y el filtro activos; el botón dice qué exportará.
- Estados: generando, sin datos (deshabilitado), error con reintento, descargado.

`GET /weather/export/?cities=` · Fase 2 y 5

### HU-08 · Seguir trabajando si falla la API externa
Como usuario quiero ver el último dato guardado de una ciudad cuando OpenWeather no responde para ella.
- El fallback es por ciudad: la otra sigue normal.
- Banner con la hora del dato y reintento automático; tarjeta marcada "BD · dato de ayer 21:10".
- Si tampoco hay datos guardados: error con Reintentar y código de referencia, sin trazas.

`source: db_fallback` · Fase 2 y 4

### HU-09 · Usar el dashboard en el móvil
Como usuario quiero las mismas funciones en el teléfono, adaptadas a la pantalla.
- Valores en filas por métrica con las dos ciudades en columnas.
- La tabla pasa a lista de tarjetas con paginación compacta.
- Botón flotante "Preguntar al agente".

Fase 4, 5 y 7

---

## Parte B · Chat pequeño con agente

Bonus · un panel sobre el dashboard, no una sección aparte.

### HU-10 · Abrir el chat sin salir del dashboard
Como usuario quiero abrir un chat pequeño mientras miro los datos.
- Desktop: panel de 400 px a la derecha; el dashboard sigue usable detrás.
- Mobile: el mismo panel a pantalla completa, con cerrar para volver.
- Un único componente para ambos tamaños.

Fase 7

### HU-11 · Preguntar en lenguaje natural
Como usuario quiero escribir preguntas sobre el clima guardado y recibir respuestas basadas en datos.
- Campo de texto con envío por botón o Enter; bloqueado mientras el run está en curso.
- Ayuda breve: ciudad, fechas y métrica; promedio, mínimo o máximo.
- Streaming no obligatorio: la respuesta aparece completa.

`POST /agent/conversations/{id}/messages/` · Fase 6 y 7

### HU-12 · Conservar el historial
Como usuario quiero que mis conversaciones sigan ahí al recargar.
- Selector compacto de conversación y botón Nueva.
- Se guardan mensajes y un registro breve de cada run: tools, argumentos y salida saneada.
- Estados de carga y error al recuperar el historial.

`GET /agent/conversations/` · Fase 6 y 7

### HU-13 · Estado del run y vista breve de tools
Como usuario quiero saber qué hace el agente y qué herramientas usó, sin ruido técnico.
- Franja en cada respuesta: estado, número de tools y duración.
- Al desplegarla: nombre de la tool, argumentos resumidos y resultado.
- Nunca claves, prompts del sistema ni trazas.

Fase 6 y 7

### HU-14 · Evidencia de cada respuesta
Como usuario quiero ver de dónde sale cada cifra.
- Bajo la respuesta: ciudad, rango, métrica, número de lecturas e IDs.
- Las cifras vienen de `calcular_estadistica`, calculadas en el backend.

Fase 6 y 7

### HU-15 · Abstención y aclaración
Como usuario quiero que el agente diga cuándo no hay datos o le falta información.
- Sin datos: "Se abstuvo", qué buscó y desde cuándo hay histórico (p. ej. Cali desde hoy).
- Falta parámetro: "Necesita aclaración" con opciones rápidas; no se llama ninguna tool.

Fase 6 y 7

### HU-16 · Errores seguros
Como usuario quiero entender que algo falló sin ver información sensible.
- Error de tool (argumentos inválidos) explicado y con corrección sugerida.
- Error del LLM: mensaje genérico, referencia del run y Reintentar; la pregunta queda guardada.

Fase 6 y 7

---

## Historias de entrega

Rol: evaluador técnico · lo que se califica además de la UI.

### HU-17 · Levantar todo con un comando *(Docker · 20 %)*
Como evaluador quiero ejecutar `docker compose up` y tener la app funcionando.
- Servicios: frontend, backend, Redis, PostgreSQL (y worker de Celery si se usa).
- Migraciones al arrancar; healthchecks antes de servir. Sin datos sembrados: todo viene de OpenWeather.
- Sin clave de OpenWeather la app arranca y muestra el fallback; sin clave de LLM el panel muestra el error seguro.

Fase 1 y 8

### HU-18 · Cambiar de modelo sin tocar código *(Bonus B · hasta +25 %)*
Como evaluador quiero cambiar el proveedor del LLM solo con configuración.
- Integración con LiteLLM; modelo en `LLM_MODEL` y claves en `.env`.
- `.env.example` sin valores reales; las credenciales nunca llegan al frontend.
- El run muestra que se usó el modelo configurado, sin exponer la clave.

Fase 6

### HU-19 · Entender la solución en el README *(Claridad · 20 %)*
Como evaluador quiero leer arquitectura, decisiones y cómo ejecutar la app.
- Diagrama de arquitectura, decisiones y trade-offs, variables, TTL de cache.
- Diseño del agente: tools, validación, abstención, evidencia.
- Limitaciones, tiempo invertido y metodología o harness de IA usado.

Fase 8

### HU-20 · Ver la demo en video *(Claridad · 20 %)*
Como evaluador quiero un video de 10 a 15 min que recorra código, UI y agente.
- Guion sobre este prototipo: Bogotá vs Medellín → cambiar a Cali (primera consulta) → Cartagena (fallback) → WS → CSV.
- Chat: pregunta con evidencia, caso sin datos (Cali en rango pasado) y tools usadas.
- Sin mostrar secretos en pantalla.

Fase 8

### HU-21 · Comprobar calidad y resiliencia *(Código y resiliencia · 20 %)*
Como evaluador quiero evidencia de que la API, las tools y el agente se comportan bien.
- Tests de endpoints y de las dos tools (bonus).
- Eval set de 5 a 10 preguntas con respuesta esperada y script de score, incluidos casos de abstención (bonus).
- Logs claros cuando falla OpenWeather o el LLM.

Fase 2, 6 y 8

---

## Herramientas del agente (únicas permitidas)

- `consultar_clima(ciudad?, desde?, hasta?)` → filas o agregados de WeatherData.
- `calcular_estadistica(ciudad, metrica, operaciones [avg, min, max], desde?, hasta?)` → valores calculados en backend.

Argumentos validados por tipo y rango. La UI nunca ofrece consultas libres, comandos ni URLs.

## Bonus contemplados en el diseño

- Reconexión WebSocket robusta: estados Reconectando y Sin tiempo real.
- Celery: refresco periódico indicado en el pie del dashboard.
- Diagrama de arquitectura: el flujo de arriba, para el README.
- Eval set y tests: HU-21. Streaming y deploy público: fuera del prototipo.

## Fuera de alcance

- Autenticación de usuarios y perfiles.
- Más de dos ciudades a la vez, alertas o pronósticos.
- Editar o borrar lecturas desde la interfaz.
- Ajustes, temas o preferencias.

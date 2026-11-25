# Prototipo: pantallas y estados

Fuente: prototipo en Claude Design (https://claude.ai/artifact/7phE7dkNHT5UuFtiopkn74), páginas
"Parte A · Dashboard" y "Parte B · Agente". Ábrelo para ver el diseño visual; aquí está lo que
hay que implementar, en texto. Requisitos funcionales: `docs/historias-usuario.md`.

Tableros del prototipo:

| Tablero | Qué muestra | Fase |
|---|---|---|
| Dashboard · Desktop (interactivo) | Selectores A/B, tarjetas, gráficos, tabla, CSV, pie técnico | 4–5 |
| Dashboard · Mobile (interactivo) | Métricas en filas con A/B en columnas, tabla como lista, botón flotante | 4–5 |
| Dashboard · Mobile · Estados | Estados de pantalla en mobile | 4–5 |
| Dashboard · Estados por componente | Matriz componente × estado (abajo) | 4–5 |
| Agente · Desktop | Panel de 400 px sobre el dashboard | 7 |
| Agente · Componente panel de chat | `AgentPanel` aislado | 7 |
| Agente · Mobile · hoja de chat | Mismo panel a pantalla completa | 7 |
| Agente · Estados del chat y del run | Estados del run y del chat (abajo) | 7 |

## Dashboard · estados por componente

Cada sección falla de forma aislada: un error en un bloque no tumba el resto del dashboard.
Mismos componentes y estados en desktop y mobile; solo cambia la disposición.

| Componente | Cargando | Vacío | Error | Fallback BD | Éxito |
|---|---|---|---|---|---|
| Tarjetas de ciudad | Skeleton (título + 3 bloques) | "Aún no hay lecturas guardadas para esta ciudad." + Consultar ahora | "No se pudo cargar esta ciudad." + Reintentar; la otra ciudad sigue visible | Pastilla "BD · hace 25 min", valores, "Lectura de las 10:17" | Pastilla de origen ("Cache Redis"), valores, "Nuevo · 10:42" |
| Gráficos | Skeleton | "Se necesitan al menos 2 lecturas para dibujar la serie." (aparece sola al llegar datos por WS) | "No se pudo cargar la serie." + Reintentar | Tramo sombreado: "sin datos desde 10:17" | Serie completa; punto resaltado = lectura nueva |
| Tabla histórica | Filas previas atenuadas al cambiar de página | "No hay registros para Medellín en el histórico." + Ver todas las ciudades | "No se pudo cargar la página 3." + Reintentar; filtro y página se conservan | No aplica: siempre lee de PostgreSQL | Filas con "Nuevo"; "1–10 de 1.248 · página 1 de 125" |
| Exportar CSV | "Generando CSV…" bloqueado | Deshabilitado: "No hay datos para exportar con este filtro." | "No se pudo generar el archivo." + Reintentar | Disponible: exporta lo guardado en BD | "Descargado · weather_bogota_2026-11-24.csv · 624 filas" |
| Conexión WebSocket | "Conectando…" | "En vivo", sin aviso si no hay eventos | "Reconectando en 5 s · intento 2" → "Sin tiempo real" + Reconectar | "En vivo": el WS sigue conectado aunque falle la API externa | "En vivo" + aviso "2 lecturas nuevas · 10:42"; la etiqueta Nuevo dura 10 s |

Banners globales:
- Fallback: "El servicio del clima no responde. Mostrando los últimos datos guardados (10:17). Reintentamos automáticamente cada minuto."
- Sin datos: "No pudimos cargar el clima y no hay datos guardados de esta ciudad." + Reintentar.

Detalles del diseño desktop:
- Botón de export con el filtro en el texto: "Exportar CSV · Ambas" / "· Medellín".
- Tabla: ID, Ciudad, Temperatura (°C), Humedad (%), Viento (m/s), Fecha y hora; **10 filas por página**; Anterior / "1 de N" / Siguiente.
- Pie técnico: Fuente OpenWeather · Cache Redis, TTL 10 min por ciudad · Histórico PostgreSQL, 10 por página · Tiempo real Django Channels `/ws/weather/` · Refresco automático cada 10 min (Celery, opcional).
- Gráficos (HU-04): serie de 24 h con selector de métrica, ciudad B en línea discontinua; barras de comparación actual por métrica, cada una con su escala.
- Colores: A azul (`#2459D6`), B naranja (`#C2571A`), iguales en tarjetas, gráficos y tabla.

## Agente · panel

- Cabecera: "Agente del clima" + etiqueta "solo histórico guardado" + cerrar (40×40 px).
- Selector de conversación (título · fecha) + botón Nueva.
- Mensajes del usuario a la derecha (oscuros); respuestas del agente a lo ancho, con:
  - Texto con las cifras en negrita.
  - "Evidencia:" + chips: ciudad · rango (17/11 → 24/11/2026) · métrica · "1.008 lecturas" · "IDs 241…1247".
  - Franja del run: "Run completado · 2 tools · 2,1 s" + Ver tools / Ocultar tools. Desplegada:
    `✓ consultar_clima ciudad=Bogotá · 17/11–24/11 → 1.008 filas`,
    `✓ calcular_estadistica temperature · avg, min, max → 13,6 · 8,9 · 19,7 (n = 1.008)`.
- Entrada: textarea de 2 filas, placeholder "Ej.: humedad máxima en Medellín el 20 de nov.", botón enviar 44×44 px, ayuda: "Pregunta por ciudad, fechas y métrica (promedio, mínimo o máximo). Usa solo consultar_clima y calcular_estadistica."

## Agente · estados del run

| Estado | Color | Cuándo |
|---|---|---|
| En cola | gris | Enviado, aún sin respuesta (estado del cliente) |
| Ejecutando | azul | Mutación pendiente: "Consultando el histórico…" con skeleton |
| Completado | verde | `succeeded` |
| Se abstuvo | ámbar | `abstained`: una tool devolvió 0 filas |
| Necesita aclaración | violeta | `needs_clarification`: falta un parámetro; **no se llama ninguna tool** |
| Error | rojo | `failed`: argumentos inválidos o fallo del LLM |

## Agente · estados del chat

| Estado | Qué se ve |
|---|---|
| Conversación vacía | "Pregunta sobre el clima guardado" + explicación de qué datos hay + 2 preguntas sugeridas como botones |
| Run en curso | Campo bloqueado ("Esperando la respuesta…"); progreso: ✓ Pregunta recibida · ⟳ `consultar_clima` ejecutando… · ○ `calcular_estadistica` en espera |
| Necesita aclaración | "¿De qué ciudad y qué métrica?…" + opciones rápidas (botones con ciudades con datos); runbox "No se llamó ninguna herramienta. Faltan: ciudad, métrica." |
| Se abstiene · sin datos | "No hay lecturas guardadas de Medellín entre el 1 y el 5 de octubre de 2026. El histórico de esa ciudad empieza el 2 de noviembre." + chips con 0 lecturas; runbox "consultar_clima · 0 filas · calcular_estadistica no se ejecutó" |
| Error de herramienta | "La fecha final es anterior a la inicial. ¿Quisiste decir del 10 al 24 de noviembre?" + botón con la corrección; runbox "✕ calcular_estadistica · argumentos inválidos · hasta < desde" |
| Error del modelo | "El asistente no está disponible en este momento. Tu pregunta quedó guardada." + Reintentar + "ref. run_7c21"; "Detalles técnicos solo en los logs del servidor." |
| Cargando historial | Skeletons de burbujas |
| Error al cargar historial | "No se pudo cargar la conversación" + Reintentar |

Ningún estado muestra claves, prompts del sistema, trazas ni consultas libres.

## Datos de la demo (HU-20)

El prototipo usa **Bogotá y Medellín** como ciudades con histórico, **Cali** como primera
consulta y **Cartagena** como ciudad en fallback. No hay seed: para que Bogotá y Medellín tengan
histórico en el video, consúltalas antes de grabar (o deja corriendo el perfil `celery`, que
refresca `TRACKED_CITIES=Bogota,Medellin`).
Para mostrar el fallback de una sola ciudad en el video: consulta Cartagena una vez con la API
funcionando (queda en BD), y luego invalida `OPENWEATHER_API_KEY` y espera a que expire su cache.

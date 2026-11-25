# User flow

Fuente: tablero "User flow" del prototipo en Claude Design
(https://claude.ai/artifact/7phE7dkNHT5UuFtiopkn74). Este diagrama sirve también para el README.

## Parte A · Dashboard (se repite por cada ciudad elegida)

```mermaid
flowchart TD
    A[Abrir la app<br/>docker compose up] --> B[Elegir ciudades A y B<br/>distintas y validadas]
    B --> C{¿Cache Redis vigente?<br/>TTL 10 min}
    C -- sí --> D[Mostrar dashboard<br/>tarjetas, gráficos, tabla]
    C -- no --> E[Consultar OpenWeather<br/>timeout y reintento]
    E --> F{¿La API responde?}
    F -- "sí · guarda y emite WS" --> D
    F -- no --> G{¿Hay datos de la ciudad en BD?}
    G -- sí --> H[Dashboard con fallback<br/>banner y dato guardado]
    G -- no --> I[Error sin datos<br/>mensaje + Reintentar]
    I -- Reintentar --> C

    D --> J[Cambiar ciudad<br/>p. ej. Cali]
    J -- vuelve a elegir ciudades --> B
    D --> K[Filtrar y paginar el histórico]
    D --> L[Exportar CSV del filtro activo]
    D --> M[Evento WebSocket · resaltar nuevos]
    D --> N[Preguntar al agente · abre el panel]
```

## Parte B · Chat pequeño (panel sobre el dashboard)

```mermaid
flowchart TD
    N[Preguntar al agente] --> P[Abrir panel de chat<br/>historial restaurado]
    P --> Q[Escribir pregunta<br/>ciudad · fechas · métrica]
    Q --> R[Run del agente<br/>LiteLLM · estado visible]
    R --> S{¿Falta un dato, parámetro<br/>o falló algo?}
    S -- no --> T[Tools tipadas<br/>consultar_clima · calcular_estadistica]
    T --> U[Respuesta + evidencia<br/>tools usadas · se guarda el run]
    S -- sí --> V[Aclara, se abstiene<br/>o error seguro]
    V -- el usuario aclara o reintenta --> Q
    U --> Q
```

## Cómo se traduce al código

| Paso del flujo | Dónde vive |
|---|---|
| ¿Cache vigente? → OpenWeather → ¿BD? | `weather/services.py › resolve_city_weather` (skill backend-django) |
| "guarda y emite WS" | `record_weather` + `broadcast_weather_created` con `on_commit` |
| Dashboard / fallback / error | `source` y `status` por ciudad en `/dashboard-data/` (`CLAUDE.md §3`) |
| Cambiar ciudad | `useComparisonStore.setCity` / `swapCities` (skill frontend-react) |
| Evento WebSocket | `useWeatherSocket` → invalidación de React Query |
| Run del agente | `agent/runner.py › run_agent` (agente.md) |
| Aclara / se abstiene / error seguro | status del run + `aviso: sin_datos` + códigos `llm_*` |

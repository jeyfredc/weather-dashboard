/**
 * Tipos del dominio compartidos por las features (solo JSDoc).
 *
 * @typedef {'A' | 'B'} Slot
 * @typedef {'cache' | 'api' | 'first_fetch' | 'db_fallback'} WeatherSource
 *
 * @typedef {object} WeatherReading
 * @property {number} [id]
 * @property {number} temperature °C
 * @property {number} humidity %
 * @property {number} wind_speed m/s
 * @property {string} timestamp ISO 8601 UTC
 *
 * @typedef {object} WeatherSummary
 * @property {number} avg_temperature
 * @property {number} min_temperature
 * @property {number} max_temperature
 * @property {number} count
 *
 * @typedef {object} CityError
 * @property {string} code
 * @property {string} detail
 * @property {string} reference
 *
 * @typedef {object} CityResult
 * @property {Slot} slot
 * @property {string} city
 * @property {'ok' | 'error'} status
 * @property {WeatherSource} [source]
 * @property {string} [observed_at]
 * @property {WeatherReading} [current]
 * @property {WeatherSummary} [summary]
 * @property {WeatherReading[]} [series]
 * @property {CityError} [error]
 *
 * @typedef {object} DashboardData
 * @property {CityResult[]} cities
 * @property {string} generated_at
 *
 * @typedef {object} WeatherRow Fila del histórico y dato del evento `weather.created`.
 * @property {number} id
 * @property {string} city
 * @property {number} temperature
 * @property {number} humidity
 * @property {number} wind_speed
 * @property {string} timestamp
 *
 * @typedef {object} HistoryPage
 * @property {number} count Total de filas con esos filtros.
 * @property {WeatherRow[]} results
 *
 * @typedef {object} Conversation
 * @property {number} id
 * @property {string} title Primera pregunta; vacío hasta que se envía.
 * @property {string} created_at
 *
 * @typedef {'succeeded' | 'abstained' | 'needs_clarification' | 'failed'} RunStatus
 *
 * @typedef {object} RunEvidence Lecturas en las que se apoya una respuesta.
 * @property {string} ciudad
 * @property {'temperature' | 'humidity' | 'wind_speed' | null} metrica
 * @property {string | null} desde ISO 8601 UTC.
 * @property {string | null} hasta ISO 8601 UTC.
 * @property {number} conteo
 * @property {number | null} id_min
 * @property {number | null} id_max
 * @property {string | null} historico_desde Primera lectura guardada de la ciudad.
 *
 * @typedef {object} ToolCallSummary
 * @property {string} name
 * @property {string} arguments_summary
 * @property {string} result_summary
 * @property {boolean} is_error
 *
 * @typedef {object} AgentRun
 * @property {number} id
 * @property {string} reference
 * @property {RunStatus} status
 * @property {string} model
 * @property {number | null} duration_ms
 * @property {number} tool_count
 * @property {string} error_code
 * @property {string[]} suggestions Ciudades con datos (solo en `needs_clarification`).
 * @property {RunEvidence[]} evidence
 * @property {ToolCallSummary[]} tool_calls
 *
 * @typedef {object} AgentMessage
 * @property {number | string} id Numérico, o `tmp-…` mientras se envía.
 * @property {'user' | 'assistant'} role
 * @property {string} content
 * @property {string} created_at
 * @property {AgentRun | null} run
 */
export {};

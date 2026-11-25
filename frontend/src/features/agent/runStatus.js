import { TONES } from '../../shared/theme.js';

const TOOL_ERROR_CODES = ['argumentos_invalidos', 'tool_desconocida', 'error_interno'];

/**
 * Texto y tono de un run según su estado (HU-13): verde completado, ámbar abstención,
 * violeta aclaración y rojo error, distinguiendo el error de una tool del resto.
 * @param {import('../../shared/types.js').AgentRun} run
 * @returns {{ label: string, tone: typeof TONES.success }}
 */
export function describeRun(run) {
  switch (run.status) {
    case 'succeeded':
      return { label: 'Run completado', tone: TONES.success };
    case 'abstained':
      return { label: 'Se abstuvo · sin datos', tone: TONES.warning };
    case 'needs_clarification':
      return { label: 'Necesita aclaración', tone: TONES.violet };
    default:
      return TOOL_ERROR_CODES.includes(run.error_code)
        ? { label: 'Error de herramienta', tone: TONES.danger }
        : { label: 'Error', tone: TONES.danger };
  }
}

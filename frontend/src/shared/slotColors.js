/**
 * Colores de las posiciones A y B a partir de los tokens del tema.
 * El color va con la posición, no con la ciudad, para que al cambiar el par siga diciendo izquierda/derecha.
 * @param {import('antd').GlobalToken} token
 * @returns {{ A: string, B: string }}
 */
export function slotColors(token) {
  return { A: token.colorPrimary, B: token.orange };
}

/** Fondos tenues de cada posición para los recuadros de valores de las tarjetas. */
export const SLOT_TINTS = { A: '#F5F7FC', B: '#FCF6F2' };

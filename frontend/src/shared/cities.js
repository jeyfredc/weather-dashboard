const CITY_PATTERN = /^[\p{L} .'-]{1,80}$/u;

/**
 * Normaliza un nombre de ciudad como el backend: trim, espacios colapsados y mayúscula inicial por palabra.
 * @param {string} value
 */
export function normalizeCity(value) {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('es')
    .replace(
      /(^|[\s'.-])(\p{L})/gu,
      (_, separator, letter) => separator + letter.toLocaleUpperCase('es'),
    );
}

/**
 * Indica si el texto es un nombre de ciudad que el backend aceptará.
 * @param {string} value
 */
export function isValidCityName(value) {
  return CITY_PATTERN.test(normalizeCity(value));
}

/**
 * Compara dos nombres de ciudad sin importar mayúsculas ni espacios.
 * @param {string} first
 * @param {string} second
 */
export function sameCity(first, second) {
  return normalizeCity(first) === normalizeCity(second);
}

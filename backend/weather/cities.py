import unicodedata

CITY_MAX_LENGTH = 80
ALLOWED_PUNCTUATION = set(" -'.")


class InvalidCityName(ValueError):
    """El nombre de ciudad está vacío, es muy largo o trae caracteres no permitidos."""


def normalize_city(value: str) -> str:
    """Limpia un nombre de ciudad: trim, espacios colapsados y title(), conservando tildes."""
    name = " ".join(value.split()).title()
    if not 1 <= len(name) <= CITY_MAX_LENGTH:
        raise InvalidCityName(
            f"El nombre de ciudad debe tener entre 1 y {CITY_MAX_LENGTH} caracteres."
        )
    if not all(char.isalpha() or char in ALLOWED_PUNCTUATION for char in name):
        raise InvalidCityName(
            f"'{name}' no es un nombre de ciudad válido: usa solo letras, espacios, guiones, "
            "apóstrofos y puntos."
        )
    return name


def fold_city(name: str) -> str:
    """Clave de comparación sin tildes ni mayúsculas: 'Bogotá' y 'bogota' dan lo mismo."""
    decomposed = unicodedata.normalize("NFKD", name)
    return "".join(char for char in decomposed if not unicodedata.combining(char)).casefold()

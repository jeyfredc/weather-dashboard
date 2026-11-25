import re
from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from weather.cities import normalize_city

DATE_ONLY = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def as_utc(value: datetime | None) -> datetime | None:
    """Interpreta como UTC una fecha sin zona horaria."""
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value


class PeriodArgs(BaseModel):
    """Rango opcional `desde`–`hasta` (ISO 8601, inclusivo) común a las dos tools."""

    model_config = ConfigDict(extra="forbid")

    desde: datetime | None = Field(None, description="Inicio del período, ISO 8601 UTC.")
    hasta: datetime | None = Field(
        None, description="Fin del período, ISO 8601 UTC. Una fecha sola incluye el día entero."
    )

    @field_validator("hasta", mode="before")
    @classmethod
    def date_means_end_of_day(cls, value):
        """'2026-11-24' como fin de período significa hasta el final de ese día."""
        if isinstance(value, str) and DATE_ONLY.match(value):
            return f"{value}T23:59:59Z"
        return value

    @field_validator("desde", "hasta")
    @classmethod
    def assume_utc(cls, value: datetime | None) -> datetime | None:
        """Las fechas sin zona horaria se leen en UTC, como el resto de la API."""
        return as_utc(value)

    @model_validator(mode="after")
    def check_period(self):
        """Rechaza un período invertido."""
        if self.desde and self.hasta and self.desde > self.hasta:
            raise ValueError("'desde' debe ser anterior a 'hasta'.")
        return self


class ConsultarClimaArgs(PeriodArgs):
    """Filtros para leer el histórico de clima guardado."""

    ciudad: str | None = Field(None, min_length=1, max_length=80)
    modo: Literal["filas", "agregado"] = "agregado"
    limite: int = Field(20, ge=1, le=50, description="Máximo de filas en modo 'filas'.")

    @field_validator("ciudad")
    @classmethod
    def normalize(cls, value: str | None) -> str | None:
        """Normaliza la ciudad igual que el resto del backend."""
        return normalize_city(value) if value else value

    @model_validator(mode="after")
    def check_filters(self):
        """Exige ciudad o rango completo para no leer todo el histórico sin filtro."""
        if not self.ciudad and not (self.desde and self.hasta):
            raise ValueError("Indica una ciudad o un rango de fechas completo.")
        return self


class CalcularEstadisticaArgs(PeriodArgs):
    """Estadística sobre una métrica del histórico, calculada en la base de datos."""

    ciudad: str = Field(..., min_length=1, max_length=80)
    metrica: Literal["temperature", "humidity", "wind_speed"]
    operaciones: list[Literal["avg", "min", "max"]] = Field(..., min_length=1, max_length=3)

    @field_validator("ciudad")
    @classmethod
    def normalize(cls, value: str) -> str:
        """Normaliza la ciudad igual que el resto del backend."""
        return normalize_city(value)

import { Flex, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { formatInteger } from '../../../shared/format.js';
import { TONES } from '../../../shared/theme.js';

const METRIC_LABELS = { temperature: 'temperatura', humidity: 'humedad', wind_speed: 'viento' };

/**
 * Día de una fecha ISO tal como lo filtra el backend (UTC), sin pasarlo a hora local:
 * `2026-11-17T00:00:00Z` sigue siendo el 17 aunque en Colombia sean las 19:00 del 16.
 * @param {string} value
 */
function utcDay(value) {
  return dayjs(value.slice(0, 10));
}

/**
 * Rango de la evidencia: "17/11 → 24/11/2026", "desde 17/11/2026" o vacío.
 * @param {import('../../../shared/types.js').RunEvidence} evidence
 */
function formatRange({ desde, hasta }) {
  if (desde && hasta)
    return `${utcDay(desde).format('DD/MM')} → ${utcDay(hasta).format('DD/MM/YYYY')}`;
  if (desde) return `desde ${utcDay(desde).format('DD/MM/YYYY')}`;
  if (hasta) return `hasta ${utcDay(hasta).format('DD/MM/YYYY')}`;
  return '';
}

/**
 * Textos de los chips de una evidencia: ciudad, rango, métrica, lecturas e IDs; si no hubo
 * lecturas, desde cuándo hay histórico de la ciudad (HU-15).
 * @param {import('../../../shared/types.js').RunEvidence} evidence
 */
function evidenceChips(evidence) {
  const chips = [evidence.ciudad, formatRange(evidence), METRIC_LABELS[evidence.metrica]];
  chips.push(`${formatInteger(evidence.conteo)} ${evidence.conteo === 1 ? 'lectura' : 'lecturas'}`);
  if (evidence.id_min !== null && evidence.id_max !== null) {
    chips.push(
      evidence.id_min === evidence.id_max
        ? `ID ${evidence.id_min}`
        : `IDs ${evidence.id_min}…${evidence.id_max}`,
    );
  }
  if (evidence.conteo === 0) {
    chips.push(
      evidence.historico_desde
        ? `histórico desde ${utcDay(evidence.historico_desde).format('D MMM YYYY')}`
        : 'sin histórico guardado',
    );
  }
  return chips.filter(Boolean);
}

/**
 * "Evidencia:" y un chip por dato que respalda la respuesta: de dónde sale cada cifra (HU-14).
 * @param {{ evidence: import('../../../shared/types.js').RunEvidence[] }} props
 */
export function EvidenceChips({ evidence }) {
  if (evidence.length === 0) return null;

  return (
    <Flex vertical gap={4}>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        Evidencia:
      </Typography.Text>
      {evidence.map((item, index) => {
        const tone = item.conteo === 0 ? TONES.warning : TONES.neutral;
        return (
          <Flex key={index} wrap gap={4}>
            {evidenceChips(item).map((chip) => (
              <Tag
                key={chip}
                bordered={false}
                style={{ margin: 0, background: tone.bg, color: tone.text, fontSize: 12 }}
              >
                {chip}
              </Tag>
            ))}
          </Flex>
        );
      })}
    </Flex>
  );
}

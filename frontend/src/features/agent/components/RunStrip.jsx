import { Button, Flex, Typography, theme } from 'antd';
import { useState } from 'react';
import { formatNumber } from '../../../shared/format.js';
import { TONES } from '../../../shared/theme.js';
import { describeRun } from '../runStatus.js';

/**
 * Resumen de una línea: estado, número de tools y duración.
 * @param {import('../../../shared/types.js').AgentRun} run
 */
function runSummary(run) {
  const parts = [describeRun(run).label];
  if (run.tool_count === 0) parts.push('No se llamó ninguna herramienta');
  else parts.push(`${run.tool_count} ${run.tool_count === 1 ? 'tool' : 'tools'}`);
  if (run.duration_ms !== null) parts.push(`${formatNumber(run.duration_ms / 1000)} s`);
  return parts.join(' · ');
}

/**
 * Franja bajo cada respuesta con el estado del run y, al desplegarla, la vista breve de cada
 * tool: `✓ consultar_clima ciudad=Bogota · 17/11–24/11 → 1.008 filas`. Sin JSON crudo (HU-13).
 * @param {{ run: import('../../../shared/types.js').AgentRun }} props
 */
export function RunStrip({ run }) {
  const [expanded, setExpanded] = useState(false);
  const { token } = theme.useToken();
  const { tone } = describeRun(run);

  return (
    <Flex
      vertical
      gap={6}
      style={{
        padding: '6px 10px',
        borderRadius: token.borderRadius,
        border: `1px solid ${token.colorBorderSecondary}`,
        background: token.colorFillQuaternary,
        fontSize: 12,
      }}
    >
      <Flex align="center" gap={8} justify="space-between">
        <Flex align="center" gap={6} style={{ minWidth: 0 }}>
          <span
            aria-hidden="true"
            style={{
              width: 7,
              height: 7,
              flexShrink: 0,
              borderRadius: '50%',
              background: tone.text,
            }}
          />
          <Typography.Text style={{ fontSize: 12 }}>{runSummary(run)}</Typography.Text>
        </Flex>
        {run.tool_calls.length > 0 && (
          <Button
            type="link"
            size="small"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            style={{ padding: 0, height: 'auto', fontSize: 12 }}
          >
            {expanded ? 'Ocultar tools' : 'Ver tools'}
          </Button>
        )}
      </Flex>
      {expanded && (
        <Flex vertical gap={4} component="ul" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {run.tool_calls.map((call, index) => (
            <li
              key={index}
              style={{
                fontFamily: 'ui-monospace, Consolas, monospace',
                fontSize: 11.5,
                overflowWrap: 'anywhere',
                color: call.is_error ? TONES.danger.text : token.colorTextSecondary,
              }}
            >
              {call.is_error ? '✕' : '✓'} <strong>{call.name}</strong> {call.arguments_summary} →{' '}
              {call.result_summary}
            </li>
          ))}
        </Flex>
      )}
    </Flex>
  );
}

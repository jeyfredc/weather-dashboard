import { Tag } from 'antd';
import { formatTime } from '../shared/format.js';

/**
 * Etiqueta verde "Nuevo · 10:42" de una lectura recién llegada por WebSocket.
 * @param {{ timestamp: string }} props Hora de la medición.
 */
export function NewTag({ timestamp }) {
  return (
    <Tag color="green" bordered={false} style={{ marginInlineEnd: 0, fontWeight: 600 }}>
      Nuevo · {formatTime(timestamp)}
    </Tag>
  );
}

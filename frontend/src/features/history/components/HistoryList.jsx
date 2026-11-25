import { Flex, List, Typography, theme } from 'antd';
import { NewTag } from '../../../realtime/NewTag.jsx';
import { useLiveStore } from '../../../realtime/useLiveStore.js';
import { slotOfCity } from '../../../shared/cities.js';
import { formatDateTime, formatNumber } from '../../../shared/format.js';
import { SlotDot } from '../../../shared/SlotDot.jsx';

/**
 * Histórico en móvil: una tarjeta por lectura y paginación compacta. Se comporta como la
 * tabla de escritorio (filas atenuadas al paginar, "Nuevo" en las recién llegadas).
 * @param {{
 *   rows: import('../../../shared/types.js').WeatherRow[],
 *   cities: [string, string],
 *   total: number,
 *   page: number,
 *   pageSize: number,
 *   loading: boolean,
 *   onPageChange: (page: number) => void,
 * }} props
 */
export function HistoryList({ rows, cities, total, page, pageSize, loading, onPageChange }) {
  const { token } = theme.useToken();
  const newReadings = useLiveStore((s) => s.newReadings);
  const newIds = new Set(newReadings.map((reading) => reading.id));

  return (
    <List
      dataSource={rows}
      loading={loading}
      style={loading ? { opacity: 0.5 } : undefined}
      split={false}
      pagination={{
        current: page,
        pageSize,
        total,
        onChange: onPageChange,
        simple: true,
        align: 'center',
      }}
      renderItem={(row) => (
        <List.Item
          key={row.id}
          style={{
            display: 'block',
            padding: 12,
            marginBottom: 8,
            border: `1px solid ${token.colorBorderSecondary}`,
            borderRadius: token.borderRadius,
          }}
        >
          <Flex align="center" gap={8} wrap>
            <SlotDot slot={slotOfCity(row.city, cities) ?? 'A'} size={8} />
            <Typography.Text strong>{row.city}</Typography.Text>
            {newIds.has(row.id) && <NewTag timestamp={row.timestamp} />}
            <Typography.Text type="secondary" style={{ marginLeft: 'auto', fontSize: 12 }}>
              {formatDateTime(row.timestamp)} · #{row.id}
            </Typography.Text>
          </Flex>
          <Typography.Text style={{ fontSize: 13 }}>
            {`${formatNumber(row.temperature)} °C · ${formatNumber(row.humidity)} % · ${formatNumber(row.wind_speed)} m/s`}
          </Typography.Text>
        </List.Item>
      )}
    />
  );
}

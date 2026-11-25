import { Flex, Table } from 'antd';
import { NewTag } from '../../../realtime/NewTag.jsx';
import { useLiveStore } from '../../../realtime/useLiveStore.js';
import { slotOfCity } from '../../../shared/cities.js';
import { formatDateTime, formatNumber } from '../../../shared/format.js';
import { SlotDot } from '../../../shared/SlotDot.jsx';

/**
 * Texto de la paginación: "1–10 de 1.248 · página 1 de 125".
 * @param {number} total
 * @param {[number, number]} range
 * @param {number} page
 * @param {number} pageSize
 */
function paginationSummary(total, [from, to], page, pageSize) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return `${from}–${to} de ${formatNumber(total)} · página ${page} de ${formatNumber(pages)}`;
}

/**
 * Tabla del histórico con paginación de servidor. Mientras llega otra página, las filas
 * anteriores se ven atenuadas; las lecturas recién llegadas llevan "Nuevo".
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
export function HistoryTable({ rows, cities, total, page, pageSize, loading, onPageChange }) {
  const newReadings = useLiveStore((s) => s.newReadings);
  const newIds = new Set(newReadings.map((reading) => reading.id));

  const columns = [
    { title: 'ID', dataIndex: 'id', width: 90 },
    {
      title: 'Ciudad',
      dataIndex: 'city',
      render: (city, row) => (
        <Flex align="center" gap={8} wrap>
          <SlotDot slot={slotOfCity(city, cities) ?? 'A'} size={8} />
          {city}
          {newIds.has(row.id) && <NewTag timestamp={row.timestamp} />}
        </Flex>
      ),
    },
    { title: 'Temperatura (°C)', dataIndex: 'temperature', align: 'right', render: formatNumber },
    { title: 'Humedad (%)', dataIndex: 'humidity', align: 'right', render: formatNumber },
    { title: 'Viento (m/s)', dataIndex: 'wind_speed', align: 'right', render: formatNumber },
    { title: 'Fecha y hora', dataIndex: 'timestamp', render: formatDateTime },
  ];

  return (
    <Table
      rowKey="id"
      size="middle"
      columns={columns}
      dataSource={rows}
      loading={loading}
      style={loading ? { opacity: 0.5 } : undefined}
      pagination={{
        current: page,
        pageSize,
        total,
        onChange: onPageChange,
        showSizeChanger: false,
        showTotal: (count, range) => paginationSummary(count, range, page, pageSize),
      }}
    />
  );
}

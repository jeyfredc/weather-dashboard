import { DownloadOutlined } from '@ant-design/icons';
import { App, Button, Flex, Tag, Tooltip, Typography } from 'antd';
import { formatNumber } from '../../../shared/format.js';
import { filteredCities } from '../api.js';
import { useExportCsv } from '../queries.js';

/**
 * Botón que descarga en CSV las ciudades y el rango activos; su texto dice qué exporta.
 * Muestra "Generando CSV…", el error con Reintentar o el archivo descargado.
 * Se monta con `key` por filtros: al cambiarlos, el estado de la descarga anterior desaparece.
 * @param {{
 *   cities: [string, string],
 *   cityFilter: 'both' | 'A' | 'B',
 *   dateRange: [string, string] | null,
 *   count: number | undefined,
 * }} props `count` es el total de filas del histórico con estos filtros.
 */
export function ExportCsvButton({ cities, cityFilter, dateRange, count }) {
  const { message } = App.useApp();
  const exportCsv = useExportCsv();
  const label = cityFilter === 'both' ? 'Ambas' : filteredCities(cities, cityFilter)[0];
  const isEmpty = count === 0;

  const download = () =>
    exportCsv.mutate(
      { cities, filters: { cityFilter, dateRange } },
      { onError: (error) => message.error(error.message) },
    );

  return (
    <Flex align="center" gap={8} wrap>
      <Tooltip title={dateRange ? null : 'Sin rango elegido se exportan los últimos 31 días.'}>
        <Button
          type="primary"
          icon={<DownloadOutlined />}
          onClick={download}
          loading={exportCsv.isPending}
          disabled={isEmpty || count === undefined}
        >
          {exportCsv.isPending ? 'Generando CSV…' : `Exportar CSV · ${label}`}
        </Button>
      </Tooltip>
      {isEmpty && (
        <Typography.Text type="secondary" style={{ fontSize: 13 }}>
          No hay datos para exportar con este filtro.
        </Typography.Text>
      )}
      {exportCsv.isError && (
        <>
          <Typography.Text type="danger" style={{ fontSize: 13 }}>
            No se pudo generar el archivo.
          </Typography.Text>
          <Button size="small" onClick={download}>
            Reintentar
          </Button>
        </>
      )}
      {exportCsv.isSuccess && (
        <Tag color="green" bordered={false} style={{ whiteSpace: 'normal', marginInlineEnd: 0 }}>
          Descargado · {exportCsv.data.filename} · {formatNumber(exportCsv.data.rows)} filas
        </Tag>
      )}
    </Flex>
  );
}

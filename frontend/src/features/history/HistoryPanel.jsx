import { Button, Empty, Grid, Result, Skeleton } from 'antd';
import { NewReadingsNotice } from '../../realtime/NewReadingsNotice.jsx';
import { Panel } from '../../shared/Panel.jsx';
import { useComparisonStore } from '../../shared/useComparisonStore.js';
import { filteredCities } from './api.js';
import { HistoryList } from './components/HistoryList.jsx';
import { HistoryTable } from './components/HistoryTable.jsx';
import { HistoryToolbar } from './components/HistoryToolbar.jsx';
import { useWeatherHistory } from './queries.js';

/**
 * Mensaje de vacío según el filtro: "No hay registros de Medellín en ese rango."
 * @param {string[]} cities Ciudades consultadas.
 * @param {boolean} hasRange
 */
function emptyDescription(cities, hasRange) {
  const where = hasRange ? 'en ese rango' : 'en el histórico';
  return `No hay registros de ${cities.join(' ni ')} ${where}.`;
}

/**
 * Sección del histórico guardado en PostgreSQL: filtros, export, aviso de lecturas nuevas y
 * tabla (lista en móvil). Funciona aunque falle OpenWeather, porque solo lee de la BD.
 */
export function HistoryPanel() {
  const cities = useComparisonStore((s) => s.cities);
  const cityFilter = useComparisonStore((s) => s.cityFilter);
  const dateRange = useComparisonStore((s) => s.dateRange);
  const page = useComparisonStore((s) => s.page);
  const pageSize = useComparisonStore((s) => s.pageSize);
  const setPage = useComparisonStore((s) => s.setPage);
  const setCityFilter = useComparisonStore((s) => s.setCityFilter);
  const isDesktop = Grid.useBreakpoint().md;
  const { data, isPending, isPlaceholderData, isError, error, refetch, isFetching } =
    useWeatherHistory(cities, { cityFilter, dateRange }, page, pageSize);

  let content;
  if (isPending) {
    content = <Skeleton active title={false} paragraph={{ rows: 8 }} />;
  } else if (isError) {
    content = (
      <Result
        status="warning"
        title={`No se pudo cargar la página ${page}.`}
        subTitle={error.message}
        extra={
          <Button type="primary" onClick={() => refetch()} loading={isFetching}>
            Reintentar
          </Button>
        }
      />
    );
  } else if (data.count === 0) {
    content = (
      <Empty description={emptyDescription(filteredCities(cities, cityFilter), Boolean(dateRange))}>
        {cityFilter !== 'both' && (
          <Button onClick={() => setCityFilter('both')}>Ver todas las ciudades</Button>
        )}
      </Empty>
    );
  } else {
    const Rows = isDesktop ? HistoryTable : HistoryList;
    content = (
      <Rows
        rows={data.results}
        cities={cities}
        total={data.count}
        page={page}
        pageSize={pageSize}
        loading={isPlaceholderData}
        onPageChange={setPage}
      />
    );
  }

  return (
    <Panel title="Histórico">
      <HistoryToolbar count={isPlaceholderData ? undefined : data?.count} />
      <NewReadingsNotice />
      {content}
    </Panel>
  );
}

import { DatePicker, Flex, Grid, Segmented } from 'antd';
import dayjs from 'dayjs';
import { SlotDot } from '../../../shared/SlotDot.jsx';
import { useComparisonStore } from '../../../shared/useComparisonStore.js';
import { ExportCsvButton } from './ExportCsvButton.jsx';

const DATE_FORMAT = 'YYYY-MM-DD';
const MAX_RANGE_DAYS = 31;

/**
 * Deshabilita días futuros y, con el inicio ya elegido, los que harían el rango mayor de 31 días.
 * @param {import('dayjs').Dayjs} current
 * @param {{ from?: import('dayjs').Dayjs }} info
 */
function isDisabledDate(current, { from }) {
  if (current.isAfter(dayjs(), 'day')) return true;
  return Boolean(from) && Math.abs(current.diff(from, 'day')) >= MAX_RANGE_DAYS;
}

/**
 * Filtros de la tabla del histórico: ciudad (Ambas / A / B), rango de días y export CSV.
 * @param {{ count: number | undefined }} props Total de filas con los filtros actuales.
 */
export function HistoryToolbar({ count }) {
  const cities = useComparisonStore((s) => s.cities);
  const cityFilter = useComparisonStore((s) => s.cityFilter);
  const dateRange = useComparisonStore((s) => s.dateRange);
  const setCityFilter = useComparisonStore((s) => s.setCityFilter);
  const setDateRange = useComparisonStore((s) => s.setDateRange);
  const isDesktop = Grid.useBreakpoint().md;

  const cityOptions = [
    { value: 'both', label: 'Ambas' },
    ...['A', 'B'].map((slot, index) => ({
      value: slot,
      label: (
        <Flex align="center" gap={6}>
          <SlotDot slot={slot} size={8} />
          {cities[index]}
        </Flex>
      ),
    })),
  ];

  return (
    <Flex align="center" gap={12} wrap>
      <Segmented
        value={cityFilter}
        onChange={setCityFilter}
        options={cityOptions}
        block={!isDesktop}
        style={isDesktop ? undefined : { width: '100%' }}
      />
      <DatePicker.RangePicker
        value={dateRange && [dayjs(dateRange[0]), dayjs(dateRange[1])]}
        onChange={(dates) =>
          setDateRange(dates && [dates[0].format(DATE_FORMAT), dates[1].format(DATE_FORMAT)])
        }
        disabledDate={isDisabledDate}
        placeholder={['Desde', 'Hasta']}
        format="D MMM YYYY"
        allowClear
        style={isDesktop ? undefined : { width: '100%' }}
      />
      <span style={isDesktop ? { marginLeft: 'auto' } : undefined}>
        <ExportCsvButton
          key={[...cities, cityFilter, dateRange].join('|')}
          cities={cities}
          cityFilter={cityFilter}
          dateRange={dateRange}
          count={count}
        />
      </span>
    </Flex>
  );
}

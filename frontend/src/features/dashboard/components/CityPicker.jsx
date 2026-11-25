import { SwapOutlined } from '@ant-design/icons';
import { Badge, Button, Flex, Grid, Tooltip, theme } from 'antd';
import { slotColors } from '../../../shared/slotColors.js';
import { useComparisonStore } from '../../../shared/useComparisonStore.js';
import { CitySelect } from './CitySelect.jsx';

/**
 * Elección de las ciudades A y B con botón para intercambiarlas.
 * Cambiar el par cambia la query key del dashboard; no hace falta coordinar nada más.
 */
export function CityPicker() {
  const [cityA, cityB] = useComparisonStore((s) => s.cities);
  const setCity = useComparisonStore((s) => s.setCity);
  const swapCities = useComparisonStore((s) => s.swapCities);
  const { token } = theme.useToken();
  const colors = slotColors(token);
  const isDesktop = Grid.useBreakpoint().md;

  return (
    <Flex vertical={!isDesktop} gap="small" align={isDesktop ? 'flex-end' : 'stretch'}>
      <Flex vertical gap={4} flex={1}>
        <Badge color={colors.A} text="Ciudad A" />
        <CitySelect
          label="Ciudad A"
          value={cityA}
          otherCity={cityB}
          onChange={(city) => setCity('A', city)}
        />
      </Flex>
      <Tooltip title="Intercambiar ciudades">
        <Button
          aria-label="Intercambiar ciudades"
          icon={<SwapOutlined rotate={isDesktop ? 0 : 90} />}
          onClick={swapCities}
          style={{ alignSelf: 'center' }}
        />
      </Tooltip>
      <Flex vertical gap={4} flex={1}>
        <Badge color={colors.B} text="Ciudad B" />
        <CitySelect
          label="Ciudad B"
          value={cityB}
          otherCity={cityA}
          onChange={(city) => setCity('B', city)}
        />
      </Flex>
    </Flex>
  );
}

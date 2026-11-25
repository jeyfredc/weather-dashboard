import { Button, Flex, Grid, Typography, theme } from 'antd';
import { useComparisonStore } from '../../../shared/useComparisonStore.js';
import { CitySelect } from './CitySelect.jsx';

/** Flechas de intercambio del prototipo (izquierda arriba, derecha abajo). */
function SwapIcon() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7" />
    </svg>
  );
}

/**
 * Elección de las ciudades A y B con botón para intercambiarlas.
 * Cambiar el par cambia la query key del dashboard; no hace falta coordinar nada más.
 * En desktop va en un panel blanco con una ayuda; en móvil, los dos selectores en una fila.
 */
export function CityPicker() {
  const [cityA, cityB] = useComparisonStore((s) => s.cities);
  const setCity = useComparisonStore((s) => s.setCity);
  const swapCities = useComparisonStore((s) => s.swapCities);
  const isDesktop = Grid.useBreakpoint().md;
  const { token } = theme.useToken();

  const panelStyle = isDesktop
    ? {
        background: token.colorBgContainer,
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: token.borderRadiusLG,
        padding: '16px 20px',
      }
    : undefined;

  return (
    <Flex
      component="section"
      aria-label="Ciudades"
      align="flex-end"
      gap={isDesktop ? 12 : 8}
      wrap={isDesktop}
      style={panelStyle}
    >
      <Flex vertical gap={6} style={{ flex: '1 1 220px', minWidth: 0 }}>
        <label htmlFor="city-a" style={{ fontSize: isDesktop ? 13 : 12, fontWeight: 600 }}>
          Ciudad A
        </label>
        <CitySelect
          id="city-a"
          slot="A"
          value={cityA}
          otherCity={cityB}
          onChange={(city) => setCity('A', city)}
        />
      </Flex>
      <Button
        size="large"
        aria-label="Intercambiar ciudades"
        icon={<SwapIcon />}
        onClick={swapCities}
        style={{ width: 44, flex: 'none' }}
      />
      <Flex vertical gap={6} style={{ flex: '1 1 220px', minWidth: 0 }}>
        <label htmlFor="city-b" style={{ fontSize: isDesktop ? 13 : 12, fontWeight: 600 }}>
          Ciudad B
        </label>
        <CitySelect
          id="city-b"
          slot="B"
          value={cityB}
          otherCity={cityA}
          onChange={(city) => setCity('B', city)}
        />
      </Flex>
      {isDesktop && (
        <Typography.Text type="secondary" style={{ flex: '1 1 260px', fontSize: 13 }}>
          La ciudad elegida en un selector aparece deshabilitada en el otro. El color va con la
          posición: A azul, B naranja.
        </Typography.Text>
      )}
    </Flex>
  );
}

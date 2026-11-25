import { theme } from 'antd';
import { slotColors } from '../../../shared/slotColors.js';

/**
 * Punto con el color de la posición A o B; acompaña al nombre de la ciudad en todo el dashboard.
 * @param {{ slot: import('../../../shared/types.js').Slot, size?: number }} props
 */
export function SlotDot({ slot, size = 10 }) {
  const { token } = theme.useToken();
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-block',
        flex: 'none',
        width: size,
        height: size,
        borderRadius: '50%',
        background: slotColors(token)[slot],
      }}
    />
  );
}

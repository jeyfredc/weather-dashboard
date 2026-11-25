import { Flex, Grid, Typography, theme } from 'antd';
import { HEADING_FONT } from '../../../shared/theme.js';

/**
 * Bloque blanco con borde y radio del prototipo; con `title` lleva un encabezado y, a su
 * derecha, `extra` (p. ej. el selector de métrica).
 * @param {{
 *   title?: string,
 *   extra?: import('react').ReactNode,
 *   label?: string,
 *   children: import('react').ReactNode,
 *   style?: import('react').CSSProperties,
 * }} props
 */
export function Panel({ title, extra, label, children, style }) {
  const { token } = theme.useToken();
  const isDesktop = Grid.useBreakpoint().md;

  return (
    <Flex
      component="section"
      aria-label={label ?? title}
      vertical
      gap={isDesktop ? 16 : 12}
      style={{
        height: '100%',
        padding: isDesktop ? 20 : 14,
        background: token.colorBgContainer,
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: token.borderRadiusLG,
        ...style,
      }}
    >
      {title && (
        <Flex align="center" gap={12} wrap>
          <Typography.Title
            level={2}
            style={{ margin: 0, fontFamily: HEADING_FONT, fontSize: isDesktop ? 18 : 16 }}
          >
            {title}
          </Typography.Title>
          {extra}
        </Flex>
      )}
      {children}
    </Flex>
  );
}

import { Flex, Grid, Layout, Typography, theme } from 'antd';
import { DashboardPage } from '../features/dashboard/DashboardPage.jsx';
import { HEADING_FONT } from '../shared/theme.js';

const CONTENT_WIDTH = 1280;

/** Estructura de la página: cabecera blanca con el nombre de la app y el dashboard centrado. */
export function AppLayout() {
  const isDesktop = Grid.useBreakpoint().md;
  const { token } = theme.useToken();
  const gutter = isDesktop ? 24 : 16;

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Header
        style={{
          height: isDesktop ? 64 : 56,
          lineHeight: 'normal',
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <Flex
          align="center"
          gap={10}
          style={{
            maxWidth: CONTENT_WIDTH,
            height: '100%',
            margin: '0 auto',
            paddingInline: gutter,
          }}
        >
          {isDesktop && (
            <svg
              aria-hidden="true"
              width="28"
              height="28"
              viewBox="0 0 28 28"
              fill="none"
              stroke={token.colorText}
              strokeWidth="2"
              strokeLinecap="round"
            >
              <circle cx="11" cy="11" r="4" />
              <path d="M11 2v2M11 18v2M2 11h2M18 11h2M4.6 4.6l1.4 1.4M16 16l1.4 1.4M4.6 17.4L6 16M16 6l1.4-1.4" />
              <path d="M14 24h9a3 3 0 0 0 0-6 5 5 0 0 0-9.5 1.5A2.3 2.3 0 0 0 14 24z" />
            </svg>
          )}
          <Typography.Title
            level={1}
            style={{ margin: 0, fontFamily: HEADING_FONT, fontSize: isDesktop ? 20 : 18 }}
          >
            Clima Comparado
          </Typography.Title>
        </Flex>
      </Layout.Header>
      <Layout.Content
        style={{ width: '100%', maxWidth: CONTENT_WIDTH, margin: '0 auto', padding: gutter }}
      >
        <DashboardPage />
      </Layout.Content>
    </Layout>
  );
}

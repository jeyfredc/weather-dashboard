import { Grid, Layout, Typography } from 'antd';
import { DashboardPage } from '../features/dashboard/DashboardPage.jsx';

/** Estructura de la página: cabecera y el dashboard centrado. */
export function AppLayout() {
  const screens = Grid.useBreakpoint();

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Header style={{ display: 'flex', alignItems: 'center', paddingInline: 16 }}>
        <Typography.Title level={4} style={{ color: '#fff', margin: 0 }}>
          Weather Dashboard
        </Typography.Title>
      </Layout.Header>
      <Layout.Content
        style={{
          padding: screens.md ? 24 : 16,
          width: '100%',
          maxWidth: 1200,
          marginInline: 'auto',
        }}
      >
        <DashboardPage />
      </Layout.Content>
    </Layout>
  );
}

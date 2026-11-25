import { App as AntApp, ConfigProvider, Empty, Layout, Typography } from 'antd';
import esES from 'antd/locale/es_ES';

/**
 * Raíz de la aplicación: tema y locale de Ant Design y el layout base de la página.
 */
export default function App() {
  return (
    <ConfigProvider locale={esES}>
      <AntApp>
        <Layout style={{ minHeight: '100vh' }}>
          <Layout.Header style={{ display: 'flex', alignItems: 'center' }}>
            <Typography.Title level={4} style={{ color: '#fff', margin: 0 }}>
              Weather Dashboard
            </Typography.Title>
          </Layout.Header>
          <Layout.Content style={{ padding: 24 }}>
            <Empty description="El dashboard llega en la siguiente fase." />
          </Layout.Content>
        </Layout>
      </AntApp>
    </ConfigProvider>
  );
}

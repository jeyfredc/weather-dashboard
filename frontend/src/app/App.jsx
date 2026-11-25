import { App as AntApp, ConfigProvider } from 'antd';
import esES from 'antd/locale/es_ES';
import { appTheme } from '../shared/theme.js';
import { AppLayout } from './AppLayout.jsx';
import { Providers } from './providers.jsx';

/**
 * Raíz de la aplicación: tema y locale de Ant Design, React Query y el layout.
 */
export default function App() {
  return (
    <ConfigProvider locale={esES} theme={appTheme}>
      <AntApp>
        <Providers>
          <AppLayout />
        </Providers>
      </AntApp>
    </ConfigProvider>
  );
}

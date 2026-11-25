import { App as AntApp, ConfigProvider } from 'antd';
import esES from 'antd/locale/es_ES';
import { AppLayout } from './AppLayout.jsx';
import { Providers } from './providers.jsx';

// Colores de las posiciones A (azul) y B (naranja) del prototipo; slotColors() los lee del tema.
const appTheme = { token: { colorPrimary: '#2459D6', orange: '#C2571A' } };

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

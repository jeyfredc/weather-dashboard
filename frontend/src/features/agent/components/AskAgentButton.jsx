import { MessageOutlined } from '@ant-design/icons';
import { Button, FloatButton, Grid } from 'antd';
import { useAgentStore } from '../useAgentStore.js';

/**
 * Abre el chat: botón "Preguntar al agente" en la cabecera en desktop y botón flotante en
 * móvil, que se oculta mientras el panel está abierto.
 */
export function AskAgentButton() {
  const isOpen = useAgentStore((s) => s.isOpen);
  const open = useAgentStore((s) => s.open);
  const isDesktop = Grid.useBreakpoint().md;

  if (isDesktop) {
    return (
      <Button icon={<MessageOutlined />} onClick={open}>
        Preguntar al agente
      </Button>
    );
  }
  if (isOpen) return null;
  return (
    <FloatButton
      type="primary"
      icon={<MessageOutlined />}
      onClick={open}
      aria-label="Preguntar al agente"
      style={{ width: 56, height: 56, insetInlineEnd: 16, bottom: 16 }}
    />
  );
}

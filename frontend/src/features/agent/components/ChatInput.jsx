import { SendOutlined } from '@ant-design/icons';
import { Button, Flex, Input, Typography } from 'antd';
import { useState } from 'react';

const MAX_LENGTH = 1000;

/**
 * Campo de la pregunta: Enter envía y Shift+Enter hace salto de línea. Bloqueado mientras el
 * run está en curso (HU-11).
 * @param {{ onSend: (text: string) => void, busy: boolean }} props
 */
export function ChatInput({ onSend, busy }) {
  const [text, setText] = useState('');
  const canSend = !busy && text.trim().length > 0;

  function submit() {
    if (!canSend) return;
    onSend(text.trim());
    setText('');
  }

  function handleKeyDown(event) {
    // isComposing: no enviar al confirmar una tilde o un carácter compuesto con Enter.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <Flex vertical gap={6}>
      <Flex gap={8} align="flex-end">
        <Input.TextArea
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={handleKeyDown}
          disabled={busy}
          maxLength={MAX_LENGTH}
          autoSize={{ minRows: 2, maxRows: 4 }}
          placeholder={
            busy ? 'Esperando la respuesta…' : 'Ej.: humedad máxima en Medellín el 20 de nov.'
          }
          aria-label="Pregunta para el agente"
        />
        <Button
          type="primary"
          icon={<SendOutlined />}
          onClick={submit}
          disabled={!canSend}
          loading={busy}
          aria-label="Enviar pregunta"
          style={{ width: 44, height: 44, flexShrink: 0 }}
        />
      </Flex>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        Pregunta por ciudad, fechas y métrica (promedio, mínimo o máximo). Usa solo consultar_clima
        y calcular_estadistica.
      </Typography.Text>
    </Flex>
  );
}

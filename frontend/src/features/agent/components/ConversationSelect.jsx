import { PlusOutlined } from '@ant-design/icons';
import { Button, Flex, Select } from 'antd';
import dayjs from 'dayjs';

/**
 * Selector compacto de conversación ("título · fecha", la más reciente arriba) y botón Nueva.
 * @param {{
 *   conversations: import('../../../shared/types.js').Conversation[] | undefined,
 *   value: number | null,
 *   onChange: (id: number) => void,
 *   onCreate: () => void,
 *   loading: boolean,
 *   creating: boolean,
 *   canCreate: boolean,
 * }} props
 */
export function ConversationSelect({
  conversations,
  value,
  onChange,
  onCreate,
  loading,
  creating,
  canCreate,
}) {
  const options = (conversations ?? []).map((conversation) => ({
    value: conversation.id,
    label: `${conversation.title || 'Conversación nueva'} · ${dayjs(conversation.created_at).format('D MMM')}`,
  }));

  return (
    <Flex gap={8}>
      <Select
        size="small"
        value={value}
        onChange={onChange}
        options={options}
        loading={loading}
        placeholder={loading ? 'Cargando conversaciones…' : 'Sin conversaciones'}
        notFoundContent="Aún no hay conversaciones."
        aria-label="Conversación"
        style={{ flex: 1, minWidth: 0 }}
      />
      <Button
        size="small"
        icon={<PlusOutlined />}
        onClick={onCreate}
        loading={creating}
        disabled={!canCreate}
      >
        Nueva
      </Button>
    </Flex>
  );
}

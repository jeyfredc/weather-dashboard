/**
 * Pastilla con punto de color para el estado de un run.
 * @param {{ label: string, tone: { bg: string, text: string } }} props
 */
export function StatusPill({ label, tone }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '2px 8px',
        borderRadius: 999,
        background: tone.bg,
        color: tone.text,
        fontSize: 12,
        fontWeight: 600,
        whiteSpace: 'nowrap',
      }}
    >
      <span
        aria-hidden="true"
        style={{ width: 7, height: 7, borderRadius: '50%', background: 'currentColor' }}
      />
      {label}
    </span>
  );
}

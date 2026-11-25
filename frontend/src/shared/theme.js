/** Fuente de títulos y cifras grandes del prototipo; el texto corrido usa Inter (tema de AntD). */
export const HEADING_FONT = "'Space Grotesk', Inter, system-ui, sans-serif";

/**
 * Colores de los avisos y pastillas del prototipo, por tono.
 * `bg` fondo, `border` borde y `text` texto, con contraste suficiente entre sí.
 */
export const TONES = {
  neutral: { bg: '#EEF0F4', border: '#E3E6EB', text: '#2B303B' },
  info: { bg: '#EAF0FD', border: '#BCD0F7', text: '#163A8A' },
  warning: { bg: '#FFF4DB', border: '#F2C46D', text: '#6E3C00' },
  success: { bg: '#E7F6EC', border: '#A6DDB7', text: '#1E6B3A' },
  danger: { bg: '#FDECEA', border: '#F5B5AE', text: '#B42318' },
  violet: { bg: '#F1ECFB', border: '#CDBDF0', text: '#5B2BB5' },
};

/** Tema de Ant Design con la paleta, tipografía y radios del prototipo. */
export const appTheme = {
  token: {
    colorPrimary: '#2459D6',
    orange: '#C2571A',
    colorText: '#161A22',
    colorTextSecondary: '#5A6170',
    colorBgLayout: '#F5F6F8',
    colorBorder: '#CBD2DC',
    colorBorderSecondary: '#E3E6EB',
    colorWarningBg: TONES.warning.bg,
    colorWarningBorder: TONES.warning.border,
    colorInfoBg: TONES.info.bg,
    colorInfoBorder: TONES.info.border,
    fontFamily: 'Inter, system-ui, sans-serif',
    borderRadius: 8,
    borderRadiusLG: 12,
  },
  components: {
    Layout: { headerBg: '#FFFFFF', headerHeight: 64, headerPadding: 0 },
    // En el prototipo las acciones principales (Reintentar, Exportar CSV) son botones oscuros, no azules.
    Button: {
      colorPrimary: '#161A22',
      colorPrimaryHover: '#2B303B',
      colorPrimaryActive: '#000000',
    },
    Segmented: { itemSelectedColor: '#161A22', trackBg: '#EEF0F4' },
  },
};

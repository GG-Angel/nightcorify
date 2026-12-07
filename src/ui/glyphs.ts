const textPresentationSelector = '\uFE0E';

export const glyph = {
  dragHandle: '⠿',
  menu: '☰',
  previous: `◀${textPresentationSelector}`,
  next: `▶${textPresentationSelector}`,
  dropdown: '▼',
  close: '✕',
  arrowUp: '↑',
  arrowDown: '↓',
  arrowUpDown: '↕',
  pencil: `✎${textPresentationSelector}`,
} as const;

export const listSeparator = ' · ';

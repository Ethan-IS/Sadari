/**
 * One colour per line. An animal keeps its line's colour all day. Each is at
 * least 4.5:1 against the paper, because animal names are written in it.
 */
const LINE_COLORS: readonly string[] = [
  '#2f4b8f',
  '#b5352b',
  '#2f6b4f',
  '#7a3b7a',
  '#8f5a08',
  '#1f7180',
];

export const colorOf = (line: number): string =>
  LINE_COLORS[line % LINE_COLORS.length] ?? '#2b2118';

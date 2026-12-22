/**
 * Everything about a day that follows from its date alone: which animals
 * ride, which place sits under each line, the opening rungs, and which animal
 * a player is dealt. Integer-only so client and server always agree.
 */

import {
  applyRung,
  HOUSE,
  legalSlots,
  type Board,
  type Slot,
} from './ladder.ts';

export const LINES = 6;
export const ROWS = 14;
export const CAP = 24;
export const OPENING_RUNGS = 9;

export type Animal = { id: string; name: string; glyph: string };

export const ZODIAC: readonly Animal[] = [
  { id: 'rat', name: 'Rat', glyph: '🐭' },
  { id: 'ox', name: 'Ox', glyph: '🐮' },
  { id: 'tiger', name: 'Tiger', glyph: '🐯' },
  { id: 'rabbit', name: 'Rabbit', glyph: '🐰' },
  { id: 'dragon', name: 'Dragon', glyph: '🐲' },
  { id: 'snake', name: 'Snake', glyph: '🐍' },
  { id: 'horse', name: 'Horse', glyph: '🐴' },
  { id: 'goat', name: 'Goat', glyph: '🐑' },
  { id: 'monkey', name: 'Monkey', glyph: '🐵' },
  { id: 'rooster', name: 'Rooster', glyph: '🐔' },
  { id: 'dog', name: 'Dog', glyph: '🐶' },
  { id: 'pig', name: 'Pig', glyph: '🐷' },
];

/** FNV-1a, 32 bit. */
export const hash32 = (text: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
};

/** mulberry32. Returns integers in [0, bound). */
export const seededInt = (seed: number): ((bound: number) => number) => {
  let a = seed >>> 0;
  return (bound) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % bound;
  };
};

const shuffled = <T>(
  items: readonly T[],
  next: (bound: number) => number
): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = next(i + 1);
    const a = out[i];
    const b = out[j];
    if (a !== undefined && b !== undefined) {
      out[i] = b;
      out[j] = a;
    }
  }
  return out;
};

/** UTC calendar day, e.g. `2026-12-04`. */
export const dayKeyOf = (date: Date): string => date.toISOString().slice(0, 10);

const DAY_MS = 86_400_000;

/** Day 1 is `firstDay`, the day this community's first ladder ran. */
export const dayNumberOf = (dayKey: string, firstDay: string): number =>
  Math.round(
    (Date.parse(`${dayKey}T00:00:00Z`) - Date.parse(`${firstDay}T00:00:00Z`)) /
      DAY_MS
  ) + 1;

export type DailySetup = {
  dayKey: string;
  /** The animal at the top of each line. */
  animals: Animal[];
  /** The place (1 = best) at the bottom of each line. */
  slotRanks: number[];
  /** The board before anyone has played. */
  board: Board;
};

export const dailySetup = (dayKey: string): DailySetup => {
  const next = seededInt(hash32(`sadari:${dayKey}`));
  const animals = shuffled(ZODIAC, next).slice(0, LINES);
  const slotRanks = shuffled(
    Array.from({ length: LINES }, (_, i) => i + 1),
    next
  );
  let board: Board = { lines: LINES, rows: ROWS, cap: CAP, rungs: [] };
  for (let i = 0; i < OPENING_RUNGS; i++) {
    const open = legalSlots(board);
    const slot = open[next(open.length)];
    if (!slot) break;
    board = applyRung(board, slot, HOUSE).board;
  }
  return { dayKey, animals, slotRanks, board };
};

/** The line a player rides today. Same player, same day, same animal. */
export const lineFor = (userId: string, dayKey: string): number =>
  hash32(`${dayKey}:${userId}`) % LINES;

/**
 * Where the goblin ties its rope after the bell of `hour`. Fixed by the date
 * and the hour, so a repeated bell never ties a second one somewhere else.
 */
export const goblinSlot = (
  board: Board,
  dayKey: string,
  hour: number
): Slot | undefined => {
  const open = legalSlots(board);
  if (open.length === 0) return undefined;
  return open[seededInt(hash32(`goblin:${dayKey}:${hour}`))(open.length)];
};

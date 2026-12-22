import { nextToSnap, standings } from '../../shared/ladder';
import type { GameState } from '../../shared/protocol';

/** 1 → `1st`, 2 → `2nd`, 11 → `11th`. */
export const ordinal = (n: number): string => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  const ending = ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${ending}`;
};

const two = (n: number): string => String(n).padStart(2, '0');

/** `12:03`, or `5:12:03` when there is more than an hour left. */
export const clock = (ms: number): string => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0
    ? `${hours}:${two(minutes)}:${two(seconds)}`
    : `${two(minutes)}:${two(seconds)}`;
};

export const plural = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

/** One line a player can paste into the comments. Says how it went, not where the rope is. */
export const shareText = (state: GameState): string | null => {
  const { move, line, streak } = state.me;
  const animal = state.animals[line];
  if (!move || !animal) return null;
  const places =
    move.rankAfter === move.rankBefore
      ? `held ${ordinal(move.rankAfter)}`
      : `${ordinal(move.rankBefore)} → ${ordinal(move.rankAfter)}`;
  const stars = '★'.repeat(move.stars) + '☆'.repeat(3 - move.stars);
  const run = streak >= 2 ? ` · ${streak} days in a row` : '';
  const shift = move.otherShift;
  const rival = shift ? state.animals[shift.line] : undefined;
  const other =
    shift && rival
      ? ` · ${rival.name} ${ordinal(shift.before)} → ${ordinal(shift.after)}`
      : '';
  return `Sadari day ${state.dayNumber} · ${animal.glyph} ${animal.name} ${places} ${stars}${other}${run}`;
};

/** The ladder in words: who heads where, and every rope from the top down. */
export const describeLadder = (state: GameState): string => {
  const { animals, board, slotRanks } = state;
  const ranks = standings(board, slotRanks);
  const heading = animals
    .map(
      (animal, line) =>
        `line ${line + 1} ${animal.name}, heading for ${ordinal(ranks[line] ?? board.lines)}`
    )
    .join('; ');
  const ropes = [...board.rungs]
    .sort((a, b) => a.row - b.row || a.col - b.col)
    .map(
      (rung) =>
        `row ${rung.row + 1} between lines ${rung.col + 1} and ${rung.col + 2}`
    )
    .join('; ');
  const oldest = nextToSnap(board);
  const snaps = oldest
    ? ` The oldest rope, on row ${oldest.row + 1} between lines ${oldest.col + 1} and ${oldest.col + 2}, snaps when the next one is tied.`
    : '';
  return `Six lines, left to right: ${heading}. A walker goes down its line and crosses every rope it meets. Ropes from the top: ${ropes}.${snaps}`;
};

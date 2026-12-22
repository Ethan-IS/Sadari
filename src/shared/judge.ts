/**
 * Judging: what a rope did for the player who tied it, and what a bell pays.
 * The server calls these. The prototype's stand-in server calls the same ones.
 */

import { goblinSlot } from './daily.ts';
import {
  applyRung,
  GOBLIN,
  isLegal,
  parFor,
  standings,
  starsFor,
  type Board,
  type Slot,
} from './ladder.ts';
import type { MoveResult } from './protocol.ts';

/** What the bell pays the animals standing 1st, 2nd and 3rd. */
export const BELL_POINTS: readonly number[] = [3, 2, 1];

export type Judged = { board: Board; result: MoveResult };

/**
 * Ties a rope for the rider of `line` and scores it against the best rope
 * that was on offer. `undefined` when the slot is not legal.
 */
export const judgeMove = (
  board: Board,
  slotRanks: readonly number[],
  line: number,
  slot: Slot,
  by: string
): Judged | undefined => {
  if (!isLegal(board, slot)) return undefined;
  const par = parFor(board, slotRanks, line);
  if (!par) return undefined;
  const before = standings(board, slotRanks);
  const rankBefore = before[line] ?? board.lines;
  const applied = applyRung(board, slot, by);
  const after = standings(applied.board, slotRanks);
  const rankAfter = after[line] ?? board.lines;
  const shifts = before.flatMap((rank, other) => {
    const next = after[other];
    return other === line || next === undefined || next === rank
      ? []
      : [{ line: other, before: rank, after: next }];
  });
  shifts.sort(
    (a, b) => Math.abs(b.before - b.after) - Math.abs(a.before - a.after)
  );
  return {
    board: applied.board,
    result: {
      slot: { row: slot.row, col: slot.col },
      rankBefore,
      rankAfter,
      best: par.best,
      bestCount: par.slots.length,
      legalCount: par.legalCount,
      stars: starsFor(rankAfter, par.best),
      otherShift: shifts[0] ?? null,
      snapped: applied.snapped
        ? { row: applied.snapped.row, col: applied.snapped.col }
        : null,
    },
  };
};

/** `points[line]` is what each animal earns if the bell rings on this board. */
export const bellPoints = (
  board: Board,
  slotRanks: readonly number[]
): number[] =>
  standings(board, slotRanks).map((rank) => BELL_POINTS[rank - 1] ?? 0);

export type Rang = { board: Board; points: number[] };

/**
 * One bell: the animals standing in the top three are paid, then the goblin
 * ties a rope of its own. `hour` is the bell's number in the day, 1 to 24.
 */
export const ringBell = (
  board: Board,
  slotRanks: readonly number[],
  dayKey: string,
  hour: number
): Rang => {
  const points = bellPoints(board, slotRanks);
  const slot = goblinSlot(board, dayKey, hour);
  return {
    board: slot ? applyRung(board, slot, GOBLIN).board : board,
    points,
  };
};

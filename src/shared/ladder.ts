/**
 * Ladder rules. Pure functions shared by the client (drawing, animation) and
 * the server (the only place a move is judged).
 *
 * A board has `lines` vertical lines and `rows` heights. A rung at
 * (row, col) joins line `col` and line `col + 1` at that height. Walking down
 * a line, you cross every rung you meet.
 */

export type Slot = { row: number; col: number };

/**
 * Who tied a rope that no player tied. Usernames cannot contain `@`, so a
 * player called "goblin" is never mistaken for the goblin.
 */
export const HOUSE = '@house';
export const GOBLIN = '@goblin';

/** `by` is a username, or `HOUSE` for the opening rungs, or `GOBLIN`. */
export type Rung = Slot & { seq: number; by: string };

export type Board = {
  lines: number;
  rows: number;
  /** Most rungs the board holds. One more and the oldest snaps. */
  cap: number;
  /** Ordered oldest first (ascending `seq`). */
  rungs: readonly Rung[];
};

export type Crossing = { row: number; from: number; to: number };

export type Path = { start: number; end: number; crossings: Crossing[] };

export const slotKey = (slot: Slot): string => `${slot.row}:${slot.col}`;

const occupied = (board: Board): Set<string> =>
  new Set(board.rungs.map(slotKey));

const inRange = (board: Board, slot: Slot): boolean =>
  Number.isInteger(slot.row) &&
  Number.isInteger(slot.col) &&
  slot.row >= 0 &&
  slot.row < board.rows &&
  slot.col >= 0 &&
  slot.col < board.lines - 1;

const legalIn = (taken: Set<string>, slot: Slot): boolean =>
  !taken.has(slotKey(slot)) &&
  !taken.has(slotKey({ row: slot.row, col: slot.col - 1 })) &&
  !taken.has(slotKey({ row: slot.row, col: slot.col + 1 }));

/** A rung may go in an empty slot whose neighbours on the same row are empty. */
export const isLegal = (board: Board, slot: Slot): boolean =>
  inRange(board, slot) && legalIn(occupied(board), slot);

export const legalSlots = (board: Board): Slot[] => {
  const taken = occupied(board);
  const slots: Slot[] = [];
  for (let row = 0; row < board.rows; row++) {
    for (let col = 0; col < board.lines - 1; col++) {
      if (legalIn(taken, { row, col })) slots.push({ row, col });
    }
  }
  return slots;
};

/** The walk from the top of `start` to the bottom, with every crossing. */
export const tracePath = (board: Board, start: number): Path => {
  const taken = occupied(board);
  const crossings: Crossing[] = [];
  let line = start;
  for (let row = 0; row < board.rows; row++) {
    if (taken.has(slotKey({ row, col: line }))) {
      crossings.push({ row, from: line, to: line + 1 });
      line += 1;
    } else if (taken.has(slotKey({ row, col: line - 1 }))) {
      crossings.push({ row, from: line, to: line - 1 });
      line -= 1;
    }
  }
  return { start, end: line, crossings };
};

/** `finishes[start]` is the line each starting line ends on. */
export const finishes = (board: Board): number[] =>
  Array.from(
    { length: board.lines },
    (_, start) => tracePath(board, start).end
  );

/**
 * `slotRanks[line]` is the place (1 = best) awarded at the bottom of a line.
 * Returns the place each starting line currently earns.
 */
export const standings = (
  board: Board,
  slotRanks: readonly number[]
): number[] => finishes(board).map((end) => slotRanks[end] ?? board.lines);

/** The newest rung's number. A move is judged against the board it was aimed at. */
export const lastSeq = (board: Board): number =>
  board.rungs[board.rungs.length - 1]?.seq ?? 0;

/** The rung that snaps next, once the board is full. */
export const nextToSnap = (board: Board): Rung | undefined =>
  board.rungs.length >= board.cap ? board.rungs[0] : undefined;

export type Applied = { board: Board; placed: Rung; snapped: Rung | undefined };

/** Adds a rung. Throws if the slot is not legal. */
export const applyRung = (board: Board, slot: Slot, by: string): Applied => {
  if (!isLegal(board, slot)) {
    throw new Error(`Illegal slot ${slotKey(slot)}`);
  }
  const last = board.rungs[board.rungs.length - 1];
  const placed: Rung = {
    row: slot.row,
    col: slot.col,
    seq: (last?.seq ?? 0) + 1,
    by,
  };
  const snapped = nextToSnap(board);
  const kept = snapped ? board.rungs.slice(1) : board.rungs;
  return { board: { ...board, rungs: [...kept, placed] }, placed, snapped };
};

export type Par = {
  /** Best place `line` can reach with a single rung. */
  best: number;
  /** Every legal slot that reaches it. */
  slots: Slot[];
  /** How many legal slots there were. */
  legalCount: number;
};

/**
 * The best single rung for one starting line, judged on the board as it
 * stands (including the rung that would snap). `undefined` when no slot is
 * legal.
 */
export const parFor = (
  board: Board,
  slotRanks: readonly number[],
  line: number
): Par | undefined => {
  const candidates = legalSlots(board);
  let best = Infinity;
  let slots: Slot[] = [];
  for (const slot of candidates) {
    const rank =
      standings(applyRung(board, slot, '').board, slotRanks)[line] ??
      board.lines;
    if (rank < best) {
      best = rank;
      slots = [slot];
    } else if (rank === best) {
      slots.push(slot);
    }
  }
  return candidates.length === 0
    ? undefined
    : { best, slots, legalCount: candidates.length };
};

/** Three stars for the best possible place, two for one short, else one. */
export const starsFor = (rank: number, best: number): 1 | 2 | 3 =>
  rank <= best ? 3 : rank === best + 1 ? 2 : 1;

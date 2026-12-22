/**
 * What the server tells the client, and what the client may ask for.
 * Types only: nothing here runs.
 */

import type { Animal } from './daily.ts';
import type { Board, Slot } from './ladder.ts';

/** How one player's rope turned out. Judged once, by the server, never revised. */
export type MoveResult = {
  slot: Slot;
  /** The place the player's animal held before the rope. */
  rankBefore: number;
  /** The place it held right after. */
  rankAfter: number;
  /** The best place any single rope could have reached at that moment. */
  best: number;
  /** How many spots reached that best place. */
  bestCount: number;
  /** How many spots were open. */
  legalCount: number;
  stars: 1 | 2 | 3;
  /** The old rope that snapped to make room, if the ladder was full. */
  snapped: Slot | null;
  /** The largest change to another animal on the same move. */
  otherShift?: { line: number; before: number; after: number } | null;
};

export type Me = {
  loggedIn: boolean;
  /** Written on the rope this player ties. */
  name: string;
  /** The line of the animal this player rides today. */
  line: number;
  move: MoveResult | null;
  streak: number;
};

/** One hourly bell. `points[line]` is what each animal earned from it. */
export type Bell = { hour: number; points: number[] };

/** How a finished day ended: the animal with the most bell points. */
export type DayResult = {
  dayNumber: number;
  winner: Animal;
  points: number;
};

export type GameState = {
  dayKey: string;
  dayNumber: number;
  /** The animal at the top of each line. */
  animals: Animal[];
  /** The place (1 = best) at the bottom of each line. */
  slotRanks: number[];
  board: Board;
  me: Me;
  /** Bell points each animal has today, by line. */
  teamPoints: number[];
  bellsRung: number;
  lastBell: Bell | null;
  /** `null` on a community's first day. */
  yesterday: DayResult | null;
  /** Epoch milliseconds. */
  nextBellAt: number;
  /** Epoch milliseconds. */
  dayEndsAt: number;
};

export type RungRequest = {
  row: number;
  col: number;
  /** The newest rung the player could see when they chose. */
  basedOnSeq: number;
  /** Older clients only sent the sequence. New clients also identify the day. */
  dayKey?: string;
};

/**
 * `stale`: the ladder changed since the player looked. Nothing was tied and
 * the move is not used up.
 */
export type RungStatus = 'ok' | 'stale' | 'illegal' | 'already' | 'loggedOut';

export type RungResponse = { status: RungStatus; state: GameState };

export type LeaderRow = { name: string; stars: number };

/** Stars earned this week (Monday to Sunday, UTC), best first. */
export type Leaderboard = {
  top: LeaderRow[];
  /** Where the asking player stands, if they have played this week. `rank` starts at 1. */
  me: { rank: number; stars: number } | null;
};

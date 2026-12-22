import { GOBLIN, HOUSE, lastSeq, standings, type Slot } from './ladder.ts';
import type { GameState } from './protocol.ts';

export type RoundGoal = 'climb' | 'hold' | 'limit-loss' | 'closed';

export const goalFor = (rank: number, best: number | undefined): RoundGoal => {
  if (best === undefined) return 'closed';
  if (best < rank) return 'climb';
  return best === rank ? 'hold' : 'limit-loss';
};

export type Pick = Slot & { dayKey: string; basedOnSeq: number };

export const pickOn = (slot: Slot, state: GameState): Pick => ({
  ...slot,
  dayKey: state.dayKey,
  basedOnSeq: lastSeq(state.board),
});

export const sameRider = (before: GameState, after: GameState): boolean =>
  before.dayKey === after.dayKey &&
  before.me.loggedIn === after.me.loggedIn &&
  before.me.name === after.me.name &&
  before.me.line === after.me.line;

export const isCurrentPick = (pick: Pick, state: GameState): boolean =>
  pick.dayKey === state.dayKey && pick.basedOnSeq === lastSeq(state.board);

/** A slow request must not replace a newer board or make a spent turn reappear. */
export const isOlderSnapshot = (
  before: GameState,
  after: GameState
): boolean => {
  if (after.dayKey < before.dayKey) return true;
  if (!sameRider(before, after)) return false;
  return (
    lastSeq(after.board) < lastSeq(before.board) ||
    after.bellsRung < before.bellsRung ||
    (before.me.move !== null && after.me.move === null)
  );
};

export type BoardChange = {
  count: number;
  actor: string | null;
  rank: { before: number; after: number } | null;
};

/** A single confirmed rope has an author. A batch tells only what changed overall. */
export const boardChange = (
  before: GameState,
  after: GameState
): BoardChange | null => {
  if (!sameRider(before, after)) return null;
  const count = lastSeq(after.board) - lastSeq(before.board);
  if (count <= 0) return null;

  const by = count === 1 ? after.board.rungs.at(-1)?.by : undefined;
  const actor = by && by !== HOUSE ? by : null;
  if (!after.me.loggedIn) return { count, actor, rank: null };

  const line = after.me.line;
  const from = standings(before.board, before.slotRanks)[line];
  const to = standings(after.board, after.slotRanks)[line];
  const rank =
    from !== undefined && to !== undefined && from !== to
      ? { before: from, after: to }
      : null;
  return { count, actor, rank };
};

export const latestPlayer = (state: GameState): string | undefined =>
  state.board.rungs.findLast(
    ({ by }) => by.length > 0 && by !== HOUSE && by !== GOBLIN
  )?.by;

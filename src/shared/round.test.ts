import assert from 'node:assert/strict';
import { test } from 'node:test';

import { applyRung, GOBLIN } from './ladder.ts';
import type { GameState } from './protocol.ts';
import {
  boardChange,
  goalFor,
  isCurrentPick,
  isOlderSnapshot,
  latestPlayer,
  pickOn,
} from './round.ts';

const before: GameState = {
  dayKey: '2026-12-05',
  dayNumber: 1,
  board: { lines: 3, rows: 2, cap: 2, rungs: [] },
  animals: [],
  slotRanks: [1, 2, 3],
  me: { loggedIn: true, name: 'ann', line: 0, move: null, streak: 0 },
  teamPoints: [0, 0, 0],
  bellsRung: 0,
  lastBell: null,
  yesterday: null,
  nextBellAt: 0,
  dayEndsAt: 0,
};

const firstSlot = { row: 0, col: 0 };
const after = {
  ...before,
  board: applyRung(before.board, firstSlot, 'bo').board,
};

test('the displayed goal tracks what the current board allows', () => {
  assert.equal(goalFor(4, 2), 'climb');
  assert.equal(goalFor(4, 4), 'hold');
  assert.equal(goalFor(4, 5), 'limit-loss');
  assert.equal(goalFor(4, undefined), 'closed');
});

test('a pick is current only for the same board and day', () => {
  const pick = pickOn(firstSlot, before);
  assert.equal(isCurrentPick(pick, before), true);
  assert.equal(isCurrentPick(pick, after), false);
  assert.equal(isCurrentPick(pick, { ...before, dayKey: '2026-12-06' }), false);
});

test('a single rope identifies its player and the affected rider’s change', () => {
  assert.deepEqual(boardChange(before, after), {
    count: 1,
    actor: 'bo',
    rank: { before: 1, after: 2 },
  });
  assert.equal(boardChange(after, after), null);
  assert.equal(boardChange(before, { ...after, dayKey: '2026-12-06' }), null);
  assert.equal(
    boardChange(before, { ...after, me: { ...after.me, name: 'bo' } }),
    null
  );
});

test('a batch of ropes does not attribute its combined effect to the last actor', () => {
  const end = {
    ...after,
    board: applyRung(after.board, { row: 1, col: 1 }, GOBLIN).board,
  };
  assert.deepEqual(boardChange(before, end), {
    count: 2,
    actor: null,
    rank: { before: 1, after: 3 },
  });
  assert.equal(latestPlayer(end), 'bo');
  assert.equal(boardChange(after, end)?.actor, GOBLIN);
});

test('a delayed reply cannot restore an older board or bell', () => {
  assert.equal(isOlderSnapshot(after, before), true);
  assert.equal(isOlderSnapshot(after, { ...after, bellsRung: 1 }), false);
  assert.equal(isOlderSnapshot({ ...after, bellsRung: 1 }, after), true);
  assert.equal(
    isOlderSnapshot({ ...before, dayKey: '2026-12-06' }, after),
    true
  );
});

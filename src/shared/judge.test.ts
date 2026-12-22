import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CAP, dailySetup, dayNumberOf, goblinSlot, LINES } from './daily.ts';
import { bellPoints, judgeMove, ringBell } from './judge.ts';
import {
  GOBLIN,
  isLegal,
  legalSlots,
  parFor,
  standings,
  type Board,
} from './ladder.ts';

const day = dailySetup('2026-12-04');

test('a judged move reports the place before, after and the best on offer', () => {
  for (let line = 0; line < LINES; line++) {
    const par = parFor(day.board, day.slotRanks, line);
    assert.ok(par);
    const before = standings(day.board, day.slotRanks)[line];
    for (const slot of legalSlots(day.board)) {
      const judged = judgeMove(day.board, day.slotRanks, line, slot, 'me');
      assert.ok(judged);
      const { result, board } = judged;
      assert.equal(result.rankBefore, before);
      assert.equal(result.rankAfter, standings(board, day.slotRanks)[line]);
      assert.equal(result.best, par.best);
      assert.equal(result.bestCount, par.slots.length);
      assert.equal(result.legalCount, par.legalCount);
      assert.ok(result.rankAfter >= result.best, 'nothing beats the best');
      assert.equal(result.stars === 3, result.rankAfter === result.best);
      assert.equal(result.snapped, null, 'the opening ladder is not full');
      assert.equal(board.rungs[board.rungs.length - 1]?.by, 'me');
    }
  }
});

test('an illegal slot is not judged', () => {
  const taken = day.board.rungs[0];
  assert.ok(taken);
  assert.equal(judgeMove(day.board, day.slotRanks, 0, taken, 'me'), undefined);
  assert.equal(
    judgeMove(day.board, day.slotRanks, 0, { row: 99, col: 0 }, 'me'),
    undefined
  );
});

test('a result records how the same rope moved another animal', () => {
  const board: Board = { lines: 3, rows: 3, cap: 4, rungs: [] };
  const result = judgeMove(
    board,
    [2, 1, 3],
    0,
    { row: 1, col: 0 },
    'me'
  )?.result;
  assert.equal(result?.rankAfter, 1);
  assert.deepEqual(result?.otherShift, { line: 1, before: 1, after: 2 });

  const untouched = judgeMove(
    board,
    [2, 1, 3],
    0,
    { row: 1, col: 1 },
    'me'
  )?.result;
  assert.equal(untouched?.rankAfter, 2);
  assert.deepEqual(untouched?.otherShift, { line: 1, before: 1, after: 3 });
});

test('a move on a full ladder names the rope that snapped', () => {
  let board: Board = day.board;
  let turn = 0;
  while (board.rungs.length < CAP) {
    const open = legalSlots(board);
    const slot = open[(turn * 7) % open.length];
    assert.ok(slot);
    const judged = judgeMove(
      board,
      day.slotRanks,
      turn % LINES,
      slot,
      `p${turn}`
    );
    assert.ok(judged);
    board = judged.board;
    turn += 1;
  }
  const oldest = board.rungs[0];
  const slot = legalSlots(board)[0];
  assert.ok(oldest && slot);
  const judged = judgeMove(board, day.slotRanks, 0, slot, 'me');
  assert.ok(judged);
  assert.deepEqual(judged.result.snapped, { row: oldest.row, col: oldest.col });
  assert.equal(judged.board.rungs.length, CAP);
});

test('the bell pays 3, 2 and 1 to the top three animals', () => {
  const points = bellPoints(day.board, day.slotRanks);
  assert.deepEqual([...points].sort(), [0, 0, 0, 1, 2, 3]);
  const ranks = standings(day.board, day.slotRanks);
  assert.equal(points[ranks.indexOf(1)], 3);
  assert.equal(points[ranks.indexOf(3)], 1);
});

test('the goblin picks the same legal spot for the same bell', () => {
  const a = goblinSlot(day.board, day.dayKey, 5);
  assert.ok(a);
  assert.ok(isLegal(day.board, a));
  assert.deepEqual(goblinSlot(day.board, day.dayKey, 5), a);
});

test('day numbers count from the first day', () => {
  assert.equal(dayNumberOf('2026-12-04', '2026-12-04'), 1);
  assert.equal(dayNumberOf('2026-12-09', '2026-12-04'), 6);
  assert.equal(dayNumberOf('2027-01-01', '2026-12-31'), 2);
});

test('a bell pays the board as it stood, then the goblin ties one rope', () => {
  const rang = ringBell(day.board, day.slotRanks, day.dayKey, 1);
  assert.deepEqual(rang.points, bellPoints(day.board, day.slotRanks));
  assert.equal(rang.board.rungs.length, day.board.rungs.length + 1);
  assert.equal(rang.board.rungs[rang.board.rungs.length - 1]?.by, GOBLIN);
  assert.deepEqual(ringBell(day.board, day.slotRanks, day.dayKey, 1), rang);
});

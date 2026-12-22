import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CAP, dailySetup, lineFor, LINES, ROWS, seededInt } from './daily.ts';
import {
  applyRung,
  finishes,
  isLegal,
  legalSlots,
  nextToSnap,
  parFor,
  standings,
  starsFor,
  tracePath,
  type Board,
  type Slot,
} from './ladder.ts';

const empty = (lines = 4, rows = 4, cap = 99): Board => ({
  lines,
  rows,
  cap,
  rungs: [],
});

const withRungs = (board: Board, slots: Slot[]): Board =>
  slots.reduce((b, slot) => applyRung(b, slot, 'test').board, board);

const randomBoard = (
  next: (bound: number) => number,
  rungs: number,
  cap = 99
): Board => {
  let board: Board = { lines: LINES, rows: ROWS, cap, rungs: [] };
  for (let i = 0; i < rungs; i++) {
    const open = legalSlots(board);
    const slot = open[next(open.length)];
    if (!slot) break;
    board = applyRung(board, slot, 'test').board;
  }
  return board;
};

test('an empty ladder sends every line straight down', () => {
  assert.deepEqual(finishes(empty()), [0, 1, 2, 3]);
});

test('a walker crosses every rung it meets, in order', () => {
  //  0   1   2   3
  //  |---|   |   |   row 0
  //  |   |---|   |   row 1
  //  |   |   |---|   row 2
  const board = withRungs(empty(), [
    { row: 0, col: 0 },
    { row: 1, col: 1 },
    { row: 2, col: 2 },
  ]);
  const path = tracePath(board, 0);
  assert.equal(path.end, 3);
  assert.deepEqual(path.crossings, [
    { row: 0, from: 0, to: 1 },
    { row: 1, from: 1, to: 2 },
    { row: 2, from: 2, to: 3 },
  ]);
  assert.deepEqual(finishes(board), [3, 0, 1, 2]);
});

test('a rung cannot touch another rung on the same row', () => {
  const board = withRungs(empty(), [{ row: 1, col: 1 }]);
  assert.equal(isLegal(board, { row: 1, col: 1 }), false, 'occupied');
  assert.equal(isLegal(board, { row: 1, col: 0 }), false, 'left neighbour');
  assert.equal(isLegal(board, { row: 1, col: 2 }), false, 'right neighbour');
  assert.equal(isLegal(board, { row: 0, col: 1 }), true, 'row above');
  assert.equal(isLegal(board, { row: 2, col: 0 }), true, 'other row');
});

test('slots off the board are not legal', () => {
  const board = empty();
  assert.equal(isLegal(board, { row: -1, col: 0 }), false);
  assert.equal(isLegal(board, { row: 4, col: 0 }), false);
  assert.equal(isLegal(board, { row: 0, col: 3 }), false);
  assert.equal(isLegal(board, { row: 0.5, col: 0 }), false);
  assert.throws(() => applyRung(board, { row: 9, col: 9 }, 'test'));
});

test('the oldest rung snaps when the board is full', () => {
  const full = withRungs(empty(4, 4, 2), [
    { row: 0, col: 0 },
    { row: 1, col: 0 },
  ]);
  assert.deepEqual(nextToSnap(full), { row: 0, col: 0, seq: 1, by: 'test' });
  const { board, snapped, placed } = applyRung(full, { row: 2, col: 0 }, 'me');
  assert.equal(snapped?.seq, 1);
  assert.equal(placed.seq, 3);
  assert.deepEqual(
    board.rungs.map((r) => r.seq),
    [2, 3]
  );
  assert.equal(
    nextToSnap(withRungs(empty(4, 4, 2), [{ row: 0, col: 0 }])),
    undefined
  );
});

test('one rung swaps exactly two finishes and leaves the rest alone', () => {
  const next = seededInt(20261204);
  for (let round = 0; round < 2000; round++) {
    const board = randomBoard(next, 6 + next(14));
    const open = legalSlots(board);
    const slot = open[next(open.length)];
    assert.ok(slot);
    const before = finishes(board);
    const after = finishes(applyRung(board, slot, 'test').board);
    const moved = before.flatMap((end, line) =>
      end === after[line] ? [] : [line]
    );
    assert.equal(moved.length, 2, `round ${round}`);
    const [a, b] = moved;
    assert.ok(a !== undefined && b !== undefined);
    assert.equal(before[a], after[b]);
    assert.equal(before[b], after[a]);
  }
});

test('par is the best place any single legal rung can reach', () => {
  const next = seededInt(7);
  for (let round = 0; round < 300; round++) {
    const board = randomBoard(next, CAP, CAP);
    const ranks = dailySetup(`par-${round}`).slotRanks;
    const line = next(LINES);
    const par = parFor(board, ranks, line);
    assert.ok(par);
    const reached = legalSlots(board).map(
      (slot) => standings(applyRung(board, slot, 'x').board, ranks)[line]
    );
    assert.equal(par.best, Math.min(...reached.map((r) => r ?? LINES)));
    assert.equal(
      par.slots.length,
      reached.filter((r) => r === par.best).length
    );
    assert.equal(par.legalCount, reached.length);
  }
});

test('stars compare the place reached with the best possible', () => {
  assert.equal(starsFor(1, 1), 3);
  assert.equal(starsFor(3, 2), 2);
  assert.equal(starsFor(5, 2), 1);
});

test('a day is the same every time it is built', () => {
  const a = dailySetup('2026-12-04');
  const b = dailySetup('2026-12-04');
  assert.deepEqual(a, b);
  assert.equal(a.animals.length, LINES);
  assert.equal(new Set(a.animals.map((x) => x.id)).size, LINES);
  assert.deepEqual([...a.slotRanks].sort(), [1, 2, 3, 4, 5, 6]);
  assert.equal(a.board.rungs.length, 9);
  assert.notDeepEqual(dailySetup('2026-12-05').board.rungs, a.board.rungs);
});

test('players are dealt across all lines roughly evenly', () => {
  const counts = Array.from({ length: LINES }, () => 0);
  for (let i = 0; i < 6000; i++) {
    const line = lineFor(`t2_user${i}`, '2026-12-04');
    counts[line] = (counts[line] ?? 0) + 1;
  }
  for (const count of counts)
    assert.ok(count > 850 && count < 1150, `${counts}`);
  assert.equal(
    lineFor('t2_abc', '2026-12-04'),
    lineFor('t2_abc', '2026-12-04')
  );
});

import { createDevvitTest } from '@devvit/test/server/vitest';
import { redis } from '@devvit/web/server';
import { expect, vi } from 'vitest';

import { CAP, dailySetup, lineFor } from '../../shared/daily';
import { judgeMove, ringBell } from '../../shared/judge';
import { GOBLIN, lastSeq, legalSlots, type Slot } from '../../shared/ladder';
import type { GameState } from '../../shared/protocol';
import { api } from '../routes/api';
import { leaderboardFor, placeRung, stateFor, type Player } from './play';
import type { PostMaker } from './post';
import { keys, type DayDoc } from './store';
import { tick } from './tick';
import { bellsDue, dayStart, HOUR_MS, previousDay, weekOf } from './time';

const test = createDevvitTest();

const DAY = '2026-12-05';
const NEXT_DAY = '2026-12-06';
const MINUTE_MS = 60_000;

/** A moment `hours` and `minutes` into `dayKey`. */
const at = (dayKey: string, hours: number, minutes = 0): number =>
  dayStart(dayKey) + hours * HOUR_MS + minutes * MINUTE_MS;

const ann: Player = { userId: 't2_ann', username: 'ann' };
const bo: Player = { userId: 't2_bo', username: 'bo' };

const firstOpen = (state: GameState): Slot => {
  const slot = legalSlots(state.board)[0];
  if (!slot) throw new Error('No open slot');
  return slot;
};

const tieFirstOpen = async (player: Player, now: number) => {
  const state = await stateFor(player, now);
  return placeRung(
    player,
    { ...firstOpen(state), basedOnSeq: lastSeq(state.board) },
    now
  );
};

const storedDay = async (dayKey: string): Promise<DayDoc> => {
  const raw = await redis.get(keys.day(dayKey));
  if (!raw) throw new Error(`No day ${dayKey}`);
  const doc: DayDoc = JSON.parse(raw);
  return doc;
};

/** A post maker that only counts what it was asked for. */
const countingMaker = () => {
  const made: string[] = [];
  const make: PostMaker = async (dayKey, dayNumber) => {
    made.push(`${dayKey}#${dayNumber}`);
    return { id: `t3_post${made.length}` };
  };
  return { made, make };
};

test('bells are counted by full hours since midnight, 24 once the day is over', () => {
  expect(bellsDue(DAY, at(DAY, 0, 59))).toBe(0);
  expect(bellsDue(DAY, at(DAY, 1))).toBe(1);
  expect(bellsDue(DAY, at(DAY, 23, 59))).toBe(23);
  expect(bellsDue(DAY, at(NEXT_DAY, 0))).toBe(24);
  expect(bellsDue(DAY, at(NEXT_DAY, 13))).toBe(24);
  expect(bellsDue(NEXT_DAY, at(DAY, 13))).toBe(0);
  expect(previousDay('2027-01-01')).toBe('2026-12-31');
  expect(weekOf('2026-12-05')).toBe('2026-11-30');
  expect(weekOf('2026-12-07')).toBe('2026-12-07');
});

test('the first visitor opens the day from its date, logged in or not', async () => {
  const state = await stateFor(null, at(DAY, 0, 5));
  const setup = dailySetup(DAY);
  expect(state.dayKey).toBe(DAY);
  expect(state.dayNumber).toBe(1);
  expect(state.board.rungs).toStrictEqual(setup.board.rungs);
  expect(state.animals).toStrictEqual(setup.animals);
  expect(state.bellsRung).toBe(0);
  expect(state.me).toStrictEqual({
    loggedIn: false,
    name: '',
    line: 0,
    move: null,
    streak: 0,
  });
  expect(state.yesterday).toBeNull();
  expect(state.nextBellAt).toBe(at(DAY, 1));
  expect(state.dayEndsAt).toBe(at(NEXT_DAY, 0));
});

test('a player ties one rope a day, and it is judged by the shared rules', async () => {
  const now = at(DAY, 0, 10);
  const before = await stateFor(ann, now);
  const slot = firstOpen(before);
  const expected = judgeMove(
    before.board,
    before.slotRanks,
    lineFor(ann.userId, DAY),
    slot,
    'ann'
  );

  const answer = await placeRung(
    ann,
    { ...slot, basedOnSeq: lastSeq(before.board) },
    now
  );
  expect(answer.status).toBe('ok');
  expect(answer.state.me.move).toStrictEqual(expected?.result);
  expect(answer.state.board.rungs).toStrictEqual(expected?.board.rungs);
  expect(answer.state.me.streak).toBe(1);

  const again = await tieFirstOpen(ann, now + MINUTE_MS);
  expect(again.status).toBe('already');
  expect(again.state.board.rungs).toStrictEqual(answer.state.board.rungs);
  expect(again.state.me.move).toStrictEqual(expected?.result);
});

test('a move aimed at an old ladder is refused and not used up', async () => {
  const now = at(DAY, 0, 10);
  const seenByBo = await stateFor(bo, now);
  expect((await tieFirstOpen(ann, now)).status).toBe('ok');

  // Bo still has the ladder from before Ann's rope.
  const slots = legalSlots(seenByBo.board);
  const slot = slots[slots.length - 1];
  if (!slot) throw new Error('No open slot');
  const late = await placeRung(
    bo,
    { ...slot, basedOnSeq: lastSeq(seenByBo.board) },
    now
  );
  expect(late.status).toBe('stale');
  expect(late.state.me.move).toBeNull();
  expect(late.state.board.rungs.some((rung) => rung.by === 'bo')).toBe(false);

  const retry = await placeRung(
    bo,
    { ...slot, basedOnSeq: lastSeq(late.state.board) },
    now
  );
  expect(retry.status).toBe('ok');
  expect(
    retry.state.board.rungs.filter((rung) => rung.by === 'bo')
  ).toHaveLength(1);
});

test('a move from the previous day is stale even if both boards have the same sequence', async () => {
  const yesterday = await stateFor(ann, at(DAY, 0, 10));
  const now = at(NEXT_DAY, 0, 10);
  const today = await stateFor(ann, now);
  const slot = firstOpen(today);
  const basedOnSeq = lastSeq(yesterday.board);
  expect(basedOnSeq).toBe(lastSeq(today.board));

  const answer = await placeRung(
    ann,
    { ...slot, basedOnSeq, dayKey: DAY },
    now
  );
  expect(answer.status).toBe('stale');
  expect(answer.state.dayKey).toBe(NEXT_DAY);
  expect(answer.state.me.move).toBeNull();
  expect(answer.state.board).toStrictEqual(today.board);
  expect(
    (await placeRung(ann, { ...slot, basedOnSeq, dayKey: NEXT_DAY }, now))
      .status
  ).toBe('ok');
});

/**
 * The test Redis does not drop a transaction when its watched key changes,
 * so these two tests stand in for a lost race: the next write is thrown away
 * (after `between` has run) exactly as a beaten transaction's would be.
 */
const loseNextWrite = (between: () => Promise<void>): { lost: number } => {
  const count = { lost: 0 };
  const watch = redis.watch.bind(redis);
  vi.spyOn(redis, 'watch').mockImplementationOnce(async (...watched) => {
    const txn = await watch(...watched);
    txn.exec = async () => {
      count.lost += 1;
      await txn.discard();
      await between();
      return [];
    };
    return txn;
  });
  return count;
};

test('a write beaten by nothing but bad luck is tried again and lands once', async () => {
  const now = at(DAY, 0, 10);
  const state = await stateFor(ann, now);
  const count = loseNextWrite(async () => {});

  const answer = await placeRung(
    ann,
    { ...firstOpen(state), basedOnSeq: lastSeq(state.board) },
    now
  );
  expect(count.lost).toBe(1);
  expect(answer.status).toBe('ok');
  expect(
    answer.state.board.rungs.filter((rung) => rung.by === 'ann')
  ).toHaveLength(1);
  expect(answer.state.board.rungs).toHaveLength(state.board.rungs.length + 1);
  expect(answer.state.me.streak).toBe(1);
});

test('a write beaten by someone else’s rope comes back stale, with nothing tied', async () => {
  const now = at(DAY, 0, 10);
  const state = await stateFor(ann, now);
  const slots = legalSlots(state.board);
  const annSlot = slots[0];
  const boSlot = slots[slots.length - 1];
  if (!annSlot || !boSlot) throw new Error('No open slot');
  const basedOnSeq = lastSeq(state.board);

  // Bo's rope lands in the instant between Ann's read and Ann's write.
  loseNextWrite(async () => {
    expect((await placeRung(bo, { ...boSlot, basedOnSeq }, now)).status).toBe(
      'ok'
    );
  });
  const answer = await placeRung(ann, { ...annSlot, basedOnSeq }, now);

  expect(answer.status).toBe('stale');
  expect(answer.state.me.move).toBeNull();
  expect(answer.state.board.rungs.some((rung) => rung.by === 'ann')).toBe(
    false
  );
  expect(
    answer.state.board.rungs.filter((rung) => rung.by === 'bo')
  ).toHaveLength(1);
  expect(await redis.hLen(keys.moves(DAY))).toBe(1);
});

test('a rope cannot go where the rules do not allow, or without logging in', async () => {
  const now = at(DAY, 0, 10);
  const state = await stateFor(ann, now);
  const taken = state.board.rungs[0];
  if (!taken) throw new Error('No opening rungs');
  const basedOnSeq = lastSeq(state.board);

  for (const slot of [
    taken,
    { row: 99, col: 0 },
    { row: 0.5, col: 0 },
    { row: 0, col: -1 },
  ]) {
    const answer = await placeRung(
      ann,
      { row: slot.row, col: slot.col, basedOnSeq },
      now
    );
    expect(answer.status).toBe('illegal');
    expect(answer.state.me.move).toBeNull();
  }
  expect(lastSeq((await stateFor(ann, now)).board)).toBe(basedOnSeq);

  const anonymous = await placeRung(
    null,
    { ...firstOpen(state), basedOnSeq },
    now
  );
  expect(anonymous.status).toBe('loggedOut');
  expect(lastSeq(anonymous.state.board)).toBe(basedOnSeq);
});

test('due bells ring when anyone looks, each exactly once', async () => {
  const state = await stateFor(null, at(DAY, 3, 5));
  expect(state.bellsRung).toBe(3);
  expect(state.lastBell?.hour).toBe(3);
  expect(state.teamPoints.reduce((sum, points) => sum + points, 0)).toBe(3 * 6);
  expect(state.board.rungs.filter((rung) => rung.by === GOBLIN)).toHaveLength(
    3
  );
  expect(state.nextBellAt).toBe(at(DAY, 4));

  const later = await stateFor(ann, at(DAY, 3, 50));
  expect(later.board).toStrictEqual(state.board);
  expect(later.teamPoints).toStrictEqual(state.teamPoints);

  expect((await stateFor(null, at(DAY, 4))).bellsRung).toBe(4);
});

test('a bell pays the ladder as it stood when the hour struck', async () => {
  const tied = await tieFirstOpen(ann, at(DAY, 0, 30));
  expect(tied.status).toBe('ok');

  // Nobody looks until after the second bell. Both are rung then, in order.
  const state = await stateFor(null, at(DAY, 2, 10));
  const first = ringBell(tied.state.board, tied.state.slotRanks, DAY, 1);
  const second = ringBell(first.board, tied.state.slotRanks, DAY, 2);
  expect(state.board.rungs).toStrictEqual(second.board.rungs);
  expect(state.teamPoints).toStrictEqual(
    first.points.map((points, line) => points + (second.points[line] ?? 0))
  );
  expect(state.lastBell).toStrictEqual({ hour: 2, points: second.points });
});

test('the hourly task makes one post a day and closes the day before', async () => {
  const { made, make } = countingMaker();

  const opening = await tick(at(DAY, 0), make);
  expect(opening).toStrictEqual({
    dayKey: DAY,
    bellsRung: 0,
    postId: 't3_post1',
  });
  expect((await tick(at(DAY, 1), make)).postId).toBe('t3_post1');
  expect((await tick(at(DAY, 1), make)).bellsRung).toBe(1);
  expect(made).toStrictEqual([`${DAY}#1`]);

  // The task then misses every hour until the next morning.
  const morning = await tick(at(NEXT_DAY, 2, 0), make);
  expect(morning).toStrictEqual({
    dayKey: NEXT_DAY,
    bellsRung: 2,
    postId: 't3_post2',
  });
  expect(made).toStrictEqual([`${DAY}#1`, `${NEXT_DAY}#2`]);
  expect((await storedDay(DAY)).bellsRung).toBe(24);
});

test('a post that fails to go up is tried again at the next bell', async () => {
  const { made, make } = countingMaker();
  const failing: PostMaker = async () => {
    throw new Error('Reddit is down');
  };
  await expect(tick(at(DAY, 0), failing)).rejects.toThrow('Reddit is down');
  // The ladder itself is open even though the post is not.
  expect((await stateFor(null, at(DAY, 0, 1))).dayKey).toBe(DAY);
  expect((await tick(at(DAY, 1), make)).postId).toBe('t3_post1');
  expect(made).toHaveLength(1);
});

test('a post claim left behind by a dead request is taken over after two minutes', async () => {
  const { made, make } = countingMaker();
  const claimedAt = at(DAY, 0);
  await redis.hSet(keys.posts, { [DAY]: `creating:${claimedAt}` });

  expect((await tick(claimedAt + MINUTE_MS, make)).postId).toBeNull();
  expect(made).toHaveLength(0);
  expect((await tick(claimedAt + 3 * MINUTE_MS, make)).postId).toBe('t3_post1');
  expect(made).toHaveLength(1);
});

test('a streak grows on consecutive days and starts over after a missed one', async () => {
  const days = ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-09'];
  const streaks: number[] = [];
  let stars = 0;
  for (const dayKey of days) {
    expect((await stateFor(ann, at(dayKey, 0, 10))).me.move).toBeNull();
    const answer = await tieFirstOpen(ann, at(dayKey, 0, 10));
    expect(answer.status).toBe('ok');
    streaks.push(answer.state.me.streak);
    if (weekOf(dayKey) === '2026-12-07')
      stars += answer.state.me.move?.stars ?? 0;
  }
  expect(streaks).toStrictEqual([1, 2, 3, 1]);
  // The day after a played day, the streak still shows before today's rope.
  expect((await stateFor(ann, at('2026-12-10', 0, 1))).me.streak).toBe(1);
  expect((await stateFor(ann, at('2026-12-11', 0, 1))).me.streak).toBe(0);
  expect(await redis.zScore(keys.week('2026-12-07'), 'ann')).toBe(stars);
});

test('the ladder never holds more than its cap, however many people tie a rope', async () => {
  const now = at(DAY, 0, 20);
  for (let i = 0; i < 40; i++) {
    const answer = await tieFirstOpen(
      { userId: `t2_p${i}`, username: `p${i}` },
      now
    );
    expect(answer.status).toBe('ok');
    expect(answer.state.board.rungs.length).toBeLessThanOrEqual(CAP);
  }
  const doc = await storedDay(DAY);
  expect(doc.rungs).toHaveLength(CAP);
  expect(await redis.hLen(keys.moves(DAY))).toBe(40);
});

test('what names a player is set to expire', async () => {
  const now = Date.now();
  expect((await tieFirstOpen(ann, now)).status).toBe('ok');
  const dayKey = (await stateFor(ann, now)).dayKey;
  for (const key of [
    keys.day(dayKey),
    keys.moves(dayKey),
    keys.user(ann.userId),
  ]) {
    expect(await redis.expireTime(key), key).toBeGreaterThan(0);
  }
});

test('the HTTP routes answer for the logged-in user with the right status codes', async () => {
  const loaded = await api.request('/state');
  expect(loaded.status).toBe(200);
  const state: GameState = await loaded.json();
  expect(state.me.loggedIn).toBe(true);
  expect(state.me.name).toBe('testuser');

  const post = (body: unknown) =>
    api.request('/rung', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  expect((await post({ nonsense: true })).status).toBe(422);
  expect((await post({ ...firstOpen(state), basedOnSeq: -1 })).status).toBe(
    409
  );
  expect(
    (
      await post({
        ...firstOpen(state),
        basedOnSeq: lastSeq(state.board),
        dayKey: '1900-01-01',
      })
    ).status
  ).toBe(409);
  expect(
    (
      await post({
        ...firstOpen(state),
        basedOnSeq: lastSeq(state.board),
        dayKey: state.dayKey,
      })
    ).status
  ).toBe(200);
  expect(
    (await post({ ...firstOpen(state), basedOnSeq: lastSeq(state.board) }))
      .status
  ).toBe(403);
});

test('yesterday is reported with its winner once it has all 24 bells', async () => {
  await stateFor(null, at(DAY, 5, 30));
  expect((await storedDay(DAY)).bellsRung).toBe(5);

  // Nobody comes back until the next afternoon, and the hourly task never ran.
  const state = await stateFor(null, at(NEXT_DAY, 14, 0));
  const closed = await storedDay(DAY);
  expect(closed.bellsRung).toBe(24);
  const best = Math.max(...closed.teamPoints);
  expect(state.dayNumber).toBe(2);
  expect(state.yesterday).toStrictEqual({
    dayNumber: 1,
    winner: dailySetup(DAY).animals[closed.teamPoints.indexOf(best)],
    points: best,
  });
  expect(closed.teamPoints.reduce((sum, points) => sum + points, 0)).toBe(
    24 * 6
  );
});

test('the weekly table lists the most stars first and finds the asking player', async () => {
  expect(await leaderboardFor(ann, at(DAY, 0, 1))).toStrictEqual({
    top: [],
    me: null,
  });

  const week = keys.week(weekOf(DAY));
  for (let i = 1; i <= 12; i++)
    await redis.zAdd(week, { member: `p${i}`, score: i });
  await redis.zAdd(week, { member: 'ann', score: 2.5 });

  const table = await leaderboardFor(ann, at(DAY, 0, 1));
  expect(table.top).toHaveLength(10);
  expect(table.top[0]).toStrictEqual({ name: 'p12', stars: 12 });
  expect(table.top[9]).toStrictEqual({ name: 'p3', stars: 3 });
  expect(table.me).toStrictEqual({ rank: 11, stars: 2.5 });
  expect((await leaderboardFor(bo, at(DAY, 0, 1))).me).toBeNull();
  expect((await leaderboardFor(null, at(DAY, 0, 1))).me).toBeNull();

  // The table is the week's: the following Monday starts empty.
  expect((await leaderboardFor(ann, at('2026-12-07', 0, 1))).top).toStrictEqual(
    []
  );
});

test('a tied rope shows up in the weekly table through the route', async () => {
  const state: GameState = await (await api.request('/state')).json();
  const tied = await api.request('/rung', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...firstOpen(state),
      basedOnSeq: lastSeq(state.board),
    }),
  });
  const answer: { state: GameState } = await tied.json();
  const table = await (await api.request('/leaderboard')).json();
  expect(table).toStrictEqual({
    top: [{ name: 'testuser', stars: answer.state.me.move?.stars }],
    me: { rank: 1, stars: answer.state.me.move?.stars },
  });
});

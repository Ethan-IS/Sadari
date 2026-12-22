import { redis } from '@devvit/web/server';

import { dailySetup, dayKeyOf, dayNumberOf, lineFor } from '../../shared/daily';
import { judgeMove } from '../../shared/judge';
import { lastSeq } from '../../shared/ladder';
import type {
  DayResult,
  GameState,
  Leaderboard,
  MoveResult,
  RungRequest,
  RungResponse,
  RungStatus,
} from '../../shared/protocol';
import { ringDueBells } from './day';
import {
  boardOf,
  firstDay,
  KEEP_SECONDS,
  keys,
  openDay,
  readDay,
  writeDay,
} from './store';
import {
  BELLS_PER_DAY,
  DAY_MS,
  dayStart,
  HOUR_MS,
  previousDay,
  weekOf,
} from './time';

export type Player = { userId: string; username: string };

/** A move as stored. `stamp` marks which request tied it. */
type StoredMove = { result: MoveResult; stamp: string };

const TRIES = 3;

const readMove = async (
  dayKey: string,
  userId: string
): Promise<StoredMove | null> => {
  const raw = await redis.hGet(keys.moves(dayKey), userId);
  if (!raw) return null;
  const stored: StoredMove = JSON.parse(raw);
  return stored;
};

/** Days played in a row, counting today or, if today is not played yet, up to yesterday. */
const streakOf = async (userId: string, dayKey: string): Promise<number> => {
  const user = await redis.hGetAll(keys.user(userId));
  const alive = user.lastDay === dayKey || user.lastDay === previousDay(dayKey);
  return alive ? Number(user.streak ?? 0) : 0;
};

/** Runs once per player per day, right after their rope is tied. */
const recordPlay = async (
  player: Player,
  dayKey: string,
  stars: number
): Promise<void> => {
  const userKey = keys.user(player.userId);
  const user = await redis.hGetAll(userKey);
  // Only yesterday keeps a streak going. A gap of a day starts it over.
  const streak =
    user.lastDay === previousDay(dayKey) ? Number(user.streak ?? 0) + 1 : 1;
  await redis.hSet(userKey, {
    lastDay: dayKey,
    streak: String(streak),
    name: player.username,
  });
  await redis.expire(userKey, KEEP_SECONDS);
  const weekKey = keys.week(weekOf(dayKey));
  await redis.zIncrBy(weekKey, player.username, stars);
  await redis.expire(weekKey, KEEP_SECONDS);
};

const TOP_ROWS = 10;

/**
 * How yesterday ended, if this community had a yesterday. A day that was
 * left short of its last bell is finished here first.
 */
const resultOf = async (
  dayKey: string,
  dayNumber: number,
  now: number
): Promise<DayResult | null> => {
  const found = await readDay(dayKey);
  if (!found) return null;
  const doc =
    found.bellsRung < BELLS_PER_DAY ? await ringDueBells(dayKey, now) : found;
  const best = Math.max(...doc.teamPoints);
  const winner = dailySetup(dayKey).animals[doc.teamPoints.indexOf(best)];
  return winner ? { dayNumber, winner, points: best } : null;
};

/** This week's stars: the top of the table, and where `player` stands in it. */
export const leaderboardFor = async (
  player: Player | null,
  now: number
): Promise<Leaderboard> => {
  const key = keys.week(weekOf(dayKeyOf(new Date(now))));
  const rows = await redis.zRange(key, 0, TOP_ROWS - 1, {
    by: 'rank',
    reverse: true,
  });
  const top = rows.map((row) => ({ name: row.member, stars: row.score }));
  if (!player) return { top, me: null };
  const stars = await redis.zScore(key, player.username);
  const fromBottom = await redis.zRank(key, player.username);
  if (stars === undefined || fromBottom === undefined) return { top, me: null };
  return { top, me: { rank: (await redis.zCard(key)) - fromBottom, stars } };
};

/** Everything the screen draws, for this player (or for someone logged out), right now. */
export const stateFor = async (
  player: Player | null,
  now: number
): Promise<GameState> => {
  const dayKey = dayKeyOf(new Date(now));
  const doc = await ringDueBells(dayKey, now);
  const setup = dailySetup(dayKey);
  const start = dayStart(dayKey);
  const move = player ? await readMove(dayKey, player.userId) : null;
  const dayNumber = dayNumberOf(dayKey, await firstDay(dayKey));
  return {
    dayKey,
    dayNumber,
    animals: setup.animals,
    slotRanks: setup.slotRanks,
    board: boardOf(doc),
    me: {
      loggedIn: player !== null,
      name: player?.username ?? '',
      line: player ? lineFor(player.userId, dayKey) : 0,
      move: move?.result ?? null,
      streak: player ? await streakOf(player.userId, dayKey) : 0,
    },
    teamPoints: doc.teamPoints,
    bellsRung: doc.bellsRung,
    lastBell: doc.lastBell,
    yesterday: await resultOf(previousDay(dayKey), dayNumber - 1, now),
    nextBellAt: start + (Math.floor((now - start) / HOUR_MS) + 1) * HOUR_MS,
    dayEndsAt: start + DAY_MS,
  };
};

/**
 * Ties one rope for a player, if they have not tied one today and the ladder
 * is still as they saw it.
 *
 * Two people can ask at the same moment. Each attempt watches the ladder,
 * judges the move against what is stored, and writes the new ladder and the
 * player's result together. If someone else's write gets in first, ours is
 * dropped: we look again, and since the ladder has changed the answer is
 * `stale`, with nothing tied and the player's move still theirs to make.
 */
export const placeRung = async (
  player: Player | null,
  request: RungRequest,
  now: number
): Promise<RungResponse> => {
  if (!player) return { status: 'loggedOut', state: await stateFor(null, now) };

  const dayKey = dayKeyOf(new Date(now));
  if (request.dayKey !== undefined && request.dayKey !== dayKey) {
    return { status: 'stale', state: await stateFor(player, now) };
  }
  await ringDueBells(dayKey, now);
  const { slotRanks } = dailySetup(dayKey);
  const line = lineFor(player.userId, dayKey);
  const slot = { row: request.row, col: request.col };
  const stamp = `${now}:${Math.random().toString(36).slice(2)}`;

  let status: RungStatus = 'stale';
  for (let tries = 0; tries < TRIES; tries++) {
    const txn = await redis.watch(keys.day(dayKey));
    const doc = await openDay(dayKey, now);
    const board = boardOf(doc);

    if (await readMove(dayKey, player.userId)) {
      await txn.unwatch();
      status = 'already';
      break;
    }
    if (request.basedOnSeq !== lastSeq(board)) {
      await txn.unwatch();
      status = 'stale';
      break;
    }
    const judged = judgeMove(board, slotRanks, line, slot, player.username);
    if (!judged) {
      await txn.unwatch();
      status = 'illegal';
      break;
    }

    const stored: StoredMove = { result: judged.result, stamp };
    await writeDay(
      txn,
      { ...doc, rungs: [...judged.board.rungs] },
      now,
      async (tx) => {
        await tx.hSet(keys.moves(dayKey), {
          [player.userId]: JSON.stringify(stored),
        });
        await tx.expire(keys.moves(dayKey), KEEP_SECONDS);
      }
    );

    // Only the request whose stamp is stored tied the rope.
    if ((await readMove(dayKey, player.userId))?.stamp === stamp) {
      status = 'ok';
      try {
        await recordPlay(player, dayKey, judged.result.stars);
      } catch (error) {
        console.error(
          `Rope tied, but the streak was not recorded: ${String(error)}`
        );
      }
      break;
    }
  }

  return { status, state: await stateFor(player, now) };
};

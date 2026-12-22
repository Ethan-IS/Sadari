/**
 * What is kept in Redis, per community.
 *
 *   day:{date}         string  the day's ladder and bell tally, as JSON
 *   day:{date}:moves   hash    user id -> how that player's one rope turned out
 *   user:{id}          hash    lastDay, streak, name
 *   lb:week:{monday}   zset    username -> stars this week
 *   meta               hash    firstDay
 *   posts              hash    date -> the day's post id
 *
 * Everything that names a player expires 30 days after it was last written.
 */

import { redis, type TxClientLike } from '@devvit/web/server';

import { CAP, dailySetup, LINES, ROWS } from '../../shared/daily';
import type { Board, Rung } from '../../shared/ladder';
import type { Bell } from '../../shared/protocol';

export const KEEP_SECONDS = 30 * 24 * 60 * 60;

export const keys = {
  day: (dayKey: string): string => `day:${dayKey}`,
  moves: (dayKey: string): string => `day:${dayKey}:moves`,
  user: (userId: string): string => `user:${userId}`,
  week: (monday: string): string => `lb:week:${monday}`,
  meta: 'meta',
  posts: 'posts',
};

export const keepUntil = (now: number): Date =>
  new Date(now + KEEP_SECONDS * 1000);

/**
 * The part of a day that changes as people play. It is small (24 rungs at
 * most), so it is stored as one value and always replaced whole: a write
 * either lands completely or not at all.
 */
export type DayDoc = {
  dayKey: string;
  /** Oldest first. */
  rungs: Rung[];
  /** Bell points by line. */
  teamPoints: number[];
  bellsRung: number;
  lastBell: Bell | null;
};

export const boardOf = (doc: DayDoc): Board => ({
  lines: LINES,
  rows: ROWS,
  cap: CAP,
  rungs: doc.rungs,
});

const parseDay = (raw: string): DayDoc => {
  const doc: DayDoc = JSON.parse(raw);
  return doc;
};

/** Reads the day, opening it from the date's seed the first time anyone asks. */
export const openDay = async (dayKey: string, now: number): Promise<DayDoc> => {
  const key = keys.day(dayKey);
  const found = await redis.get(key);
  if (found) return parseDay(found);

  const setup = dailySetup(dayKey);
  const fresh: DayDoc = {
    dayKey,
    rungs: [...setup.board.rungs],
    teamPoints: setup.animals.map(() => 0),
    bellsRung: 0,
    lastBell: null,
  };
  // `nx`: if two requests open the day at once, the second leaves the first's alone.
  await redis.set(key, JSON.stringify(fresh), {
    nx: true,
    expiration: keepUntil(now),
  });
  await redis.hSetNX(keys.meta, 'firstDay', dayKey);
  const stored = await redis.get(key);
  return stored ? parseDay(stored) : fresh;
};

/** Reads a day only if it was ever opened. Never opens one. */
export const readDay = async (dayKey: string): Promise<DayDoc | null> => {
  const found = await redis.get(keys.day(dayKey));
  return found ? parseDay(found) : null;
};

export const dayExists = async (dayKey: string): Promise<boolean> =>
  (await redis.exists(keys.day(dayKey))) > 0;

/** The first day this community had a ladder. Day numbers count from it. */
export const firstDay = async (fallback: string): Promise<string> =>
  (await redis.hGet(keys.meta, 'firstDay')) ?? fallback;

/**
 * Replaces the day from inside a transaction that is watching it, with any
 * other writes that must land together.
 *
 * This does not say whether the write landed. A transaction beaten to the
 * key is dropped, and how that is reported is not something to lean on, so
 * every caller reads back afterwards and checks for its own change.
 */
export const writeDay = async (
  txn: TxClientLike,
  next: DayDoc,
  now: number,
  together: (txn: TxClientLike) => Promise<void>
): Promise<void> => {
  try {
    await txn.multi();
    await txn.set(keys.day(next.dayKey), JSON.stringify(next), {
      expiration: keepUntil(now),
    });
    await together(txn);
    await txn.exec();
  } catch (error) {
    console.warn(
      `Write to ${keys.day(next.dayKey)} did not go through: ${String(error)}`
    );
  }
};

/**
 * A stand-in server that lives in the page, for the prototype. It judges
 * moves with the same shared rules the real server will use, and fakes the
 * rest of the subreddit with a few bots so the ladder is not empty.
 */

import {
  dailySetup,
  dayKeyOf,
  dayNumberOf,
  hash32,
  lineFor,
  seededInt,
  type DailySetup,
} from '../../shared/daily';
import { judgeMove, ringBell } from '../../shared/judge';
import {
  lastSeq,
  legalSlots,
  parFor,
  type Board,
  type Slot,
} from '../../shared/ladder';
import type {
  Bell,
  DayResult,
  GameState,
  Leaderboard,
  MoveResult,
} from '../../shared/protocol';
import type { Backend } from './backend';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const BOTS_PER_HOUR = 5;
/** A new day opens mid-morning, so the ladder already has some history. */
const HOURS_ALREADY_PLAYED = 3;
const LAST_HOUR = 23;
const BELLS_PER_DAY = 24;
const TOP_ROWS = 10;

type Day = {
  setup: DailySetup;
  board: Board;
  hour: number;
  teamPoints: number[];
  lastBell: Bell | null;
  moves: ReadonlyMap<string, MoveResult>;
  bots: number;
  /** Stars the bots earned today, by name. */
  botStars: ReadonlyMap<string, number>;
  next: (bound: number) => number;
};

const botMove = (day: Day): Day => {
  const id = `bot${day.bots + 1}`;
  const counted = { ...day, bots: day.bots + 1 };
  const line = lineFor(id, day.setup.dayKey);
  const par = parFor(day.board, day.setup.slotRanks, line);
  if (!par) return counted;
  // Half the bots find a best spot, half tie a rope anywhere.
  const pool = day.next(2) === 0 ? par.slots : legalSlots(day.board);
  const slot = pool[day.next(pool.length)];
  if (!slot) return counted;
  const judged = judgeMove(day.board, day.setup.slotRanks, line, slot, id);
  if (!judged) return counted;
  return {
    ...counted,
    board: judged.board,
    botStars: new Map(day.botStars).set(id, judged.result.stars),
  };
};

const passHour = (start: Day): Day => {
  let day = start;
  for (let i = 0; i < BOTS_PER_HOUR; i++) day = botMove(day);
  const hour = day.hour + 1;
  const rang = ringBell(day.board, day.setup.slotRanks, day.setup.dayKey, hour);
  const teamPoints = day.teamPoints.map(
    (sum, line) => sum + (rang.points[line] ?? 0)
  );
  return {
    ...day,
    board: rang.board,
    hour,
    teamPoints,
    lastBell: { hour, points: rang.points },
  };
};

const openDay = (dayKey: string): Day => {
  const setup = dailySetup(dayKey);
  let day: Day = {
    setup,
    board: setup.board,
    hour: 0,
    teamPoints: setup.animals.map(() => 0),
    lastBell: null,
    moves: new Map(),
    bots: 0,
    botStars: new Map(),
    next: seededInt(hash32(`bots:${dayKey}`)),
  };
  for (let i = 0; i < HOURS_ALREADY_PLAYED; i++) day = passHour(day);
  return day;
};

export type LocalBackend = Backend & {
  /** Bots move, the bell rings, the goblin ties a rope. */
  passHour: () => void;
  /** Hand the same ladder to someone who has not moved yet. */
  nextPlayer: () => void;
  newDay: () => void;
  /** Look at the ladder as someone who is not logged in, or stop. */
  setLoggedOut: (out: boolean) => void;
  /** Someone else ties a rope right now, behind the screen's back. */
  rivalTies: () => void;
  /** This player ties a rope from another tab, behind the screen's back. */
  tieElsewhere: () => void;
  /** Every request fails until this is turned off again. */
  setOffline: (off: boolean) => void;
};

/** The animal with the most bell points once the day's last bell has rung. */
const resultOf = (start: Day, dayNumber: number): DayResult | null => {
  let day = start;
  while (day.hour < BELLS_PER_DAY) day = passHour(day);
  const points = Math.max(...day.teamPoints);
  const winner = day.setup.animals[day.teamPoints.indexOf(points)];
  return winner ? { dayNumber, winner, points } : null;
};

type Streak = { lastDay: number; days: number };

export const createLocalBackend = (): LocalBackend => {
  const startedOn = Date.now();
  const firstDay = dayKeyOf(new Date(startedOn));
  let dayOffset = 0;
  let player = 1;
  let loggedOut = false;
  let offline = false;
  let day = openDay(firstDay);
  let yesterday: DayResult | null = null;
  /** Stars from days already over. Today's are added when the table is asked for. */
  let earlier: ReadonlyMap<string, number> = new Map();
  let streaks: ReadonlyMap<string, Streak> = new Map();
  /** Stars the people at this screen earned today, by name. */
  let guestStars: ReadonlyMap<string, number> = new Map();

  const userId = (): string => `local:${player}`;
  const userName = (): string => (player === 1 ? 'you' : `guest${player}`);

  const streakNow = (): number => {
    const streak = streaks.get(userId());
    return streak && streak.lastDay >= dayOffset - 1 ? streak.days : 0;
  };

  const starsSoFar = (): Map<string, number> => {
    const stars = new Map(earlier);
    const add = (name: string, more: number): void => {
      stars.set(name, (stars.get(name) ?? 0) + more);
    };
    day.botStars.forEach((more, name) => add(name, more));
    guestStars.forEach((more, name) => add(name, more));
    return stars;
  };

  const snapshot = (): GameState => {
    const now = Date.now();
    const move = day.moves.get(userId()) ?? null;
    return {
      dayKey: day.setup.dayKey,
      dayNumber: dayNumberOf(day.setup.dayKey, firstDay),
      animals: day.setup.animals,
      slotRanks: day.setup.slotRanks,
      board: day.board,
      me: loggedOut
        ? { loggedIn: false, name: '', line: 0, move: null, streak: 0 }
        : {
            loggedIn: true,
            name: userName(),
            line: lineFor(userId(), day.setup.dayKey),
            move,
            streak: streakNow(),
          },
      teamPoints: day.teamPoints,
      bellsRung: day.hour,
      lastBell: day.lastBell,
      yesterday,
      nextBellAt: (Math.floor(now / HOUR_MS) + 1) * HOUR_MS,
      dayEndsAt: (Math.floor(now / DAY_MS) + 1) * DAY_MS,
    };
  };

  const newDay = (): void => {
    earlier = starsSoFar();
    guestStars = new Map();
    yesterday = resultOf(day, dayNumberOf(day.setup.dayKey, firstDay));
    dayOffset += 1;
    player = 1;
    day = openDay(dayKeyOf(new Date(startedOn + dayOffset * DAY_MS)));
  };

  // A short wait, so the screen has to cope with an answer that takes time.
  const later = <T>(value: () => T): Promise<T> =>
    new Promise((resolve, reject) =>
      setTimeout(() => {
        if (offline) reject(new Error('offline'));
        else resolve(value());
      }, 180)
    );

  /** Ties `slot` for whoever is at the screen and keeps their score. */
  const tieFor = (slot: Slot): boolean => {
    const me = snapshot().me;
    const judged = judgeMove(
      day.board,
      day.setup.slotRanks,
      me.line,
      slot,
      me.name
    );
    if (!judged) return false;
    day = {
      ...day,
      board: judged.board,
      moves: new Map(day.moves).set(userId(), judged.result),
    };
    guestStars = new Map(guestStars).set(me.name, judged.result.stars);
    const before = streaks.get(userId());
    streaks = new Map(streaks).set(userId(), {
      lastDay: dayOffset,
      days: before?.lastDay === dayOffset - 1 ? before.days + 1 : 1,
    });
    return true;
  };

  return {
    load: () => later(snapshot),
    place: ({ row, col, basedOnSeq, dayKey }) =>
      later(() => {
        if (loggedOut) return { status: 'loggedOut', state: snapshot() };
        if (dayKey !== day.setup.dayKey)
          return { status: 'stale', state: snapshot() };
        if (day.moves.has(userId()))
          return { status: 'already', state: snapshot() };
        if (basedOnSeq !== lastSeq(day.board))
          return { status: 'stale', state: snapshot() };
        if (!tieFor({ row, col }))
          return { status: 'illegal', state: snapshot() };
        return { status: 'ok', state: snapshot() };
      }),
    leaderboard: () =>
      later((): Leaderboard => {
        const rows = [...starsSoFar()]
          .map(([name, stars]) => ({ name, stars }))
          .sort((a, b) => b.stars - a.stars);
        const mine = loggedOut
          ? -1
          : rows.findIndex((row) => row.name === userName());
        const row = rows[mine];
        return {
          top: rows.slice(0, TOP_ROWS),
          me: row ? { rank: mine + 1, stars: row.stars } : null,
        };
      }),
    passHour: () => {
      if (day.hour >= LAST_HOUR) newDay();
      else day = passHour(day);
    },
    nextPlayer: () => {
      player += 1;
    },
    newDay,
    setLoggedOut: (out) => {
      loggedOut = out;
    },
    rivalTies: () => {
      day = botMove(day);
    },
    tieElsewhere: () => {
      const open = legalSlots(day.board);
      const slot = open[day.next(open.length)];
      if (slot && !loggedOut && !day.moves.has(userId())) tieFor(slot);
    },
    setOffline: (off) => {
      offline = off;
    },
  };
};

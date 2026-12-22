import { dayKeyOf } from '../../shared/daily';

export const HOUR_MS = 3_600_000;
export const DAY_MS = 86_400_000;
export const BELLS_PER_DAY = 24;

/** Midnight UTC at the start of `dayKey`, in epoch milliseconds. */
export const dayStart = (dayKey: string): number =>
  Date.parse(`${dayKey}T00:00:00Z`);

/**
 * How many bells should have rung for `dayKey` by `now`: one for each full
 * hour since midnight. The 24th rings as the day ends, so a finished day is
 * always owed all 24.
 */
export const bellsDue = (dayKey: string, now: number): number =>
  Math.max(
    0,
    Math.min(BELLS_PER_DAY, Math.floor((now - dayStart(dayKey)) / HOUR_MS))
  );

export const previousDay = (dayKey: string): string =>
  dayKeyOf(new Date(dayStart(dayKey) - DAY_MS));

/** The Monday of the week `dayKey` falls in. Names that week's leaderboard. */
export const weekOf = (dayKey: string): string => {
  const start = dayStart(dayKey);
  const daysSinceMonday = (new Date(start).getUTCDay() + 6) % 7;
  return dayKeyOf(new Date(start - daysSinceMonday * DAY_MS));
};

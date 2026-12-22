import { redis } from '@devvit/web/server';

import { dailySetup } from '../../shared/daily';
import { ringBell } from '../../shared/judge';
import { boardOf, keys, openDay, writeDay, type DayDoc } from './store';
import { bellsDue } from './time';

const TRIES = 4;

/** The day with every bell up to `due` rung, one after another. */
const rungUpTo = (doc: DayDoc, due: number): DayDoc => {
  const { slotRanks } = dailySetup(doc.dayKey);
  let board = boardOf(doc);
  let teamPoints = doc.teamPoints;
  let lastBell = doc.lastBell;
  for (let hour = doc.bellsRung + 1; hour <= due; hour++) {
    const rang = ringBell(board, slotRanks, doc.dayKey, hour);
    board = rang.board;
    teamPoints = teamPoints.map((sum, line) => sum + (rang.points[line] ?? 0));
    lastBell = { hour, points: rang.points };
  }
  return {
    ...doc,
    rungs: [...board.rungs],
    teamPoints,
    bellsRung: due,
    lastBell,
  };
};

/**
 * Rings every bell that is due and has not rung, and returns the day.
 *
 * Safe to call from anywhere, any number of times: the count of bells rung
 * is stored with the ladder, so a bell is never paid twice. The hourly task
 * calls this, and so does every request, which is what keeps the day moving
 * if the task runs late or not at all.
 */
export const ringDueBells = async (
  dayKey: string,
  now: number
): Promise<DayDoc> => {
  const due = bellsDue(dayKey, now);
  let doc = await openDay(dayKey, now);
  for (let tries = 0; tries < TRIES && doc.bellsRung < due; tries++) {
    const txn = await redis.watch(keys.day(dayKey));
    doc = await openDay(dayKey, now);
    if (doc.bellsRung >= due) {
      await txn.unwatch();
      break;
    }
    await writeDay(txn, rungUpTo(doc, due), now, async () => {});
    doc = await openDay(dayKey, now);
  }
  return doc;
};

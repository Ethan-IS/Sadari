import { dayKeyOf, dayNumberOf } from '../../shared/daily';
import { ringDueBells } from './day';
import { ensureDailyPost, type PostMaker } from './post';
import { dayExists, firstDay } from './store';
import { previousDay } from './time';

export type TickReport = {
  dayKey: string;
  bellsRung: number;
  postId: string | null;
};

/**
 * The hourly housekeeping. Finishes yesterday if it was left short of its
 * last bell, rings today's due bells (opening today if this is its first
 * moment), and makes sure today has a post.
 *
 * Nothing here depends on being called on time or only once. If an hour is
 * skipped the next call catches up; if two calls overlap, bells and the post
 * are still made once.
 */
export const tick = async (
  now: number,
  makePost: PostMaker
): Promise<TickReport> => {
  const today = dayKeyOf(new Date(now));
  const yesterday = previousDay(today);
  if (await dayExists(yesterday)) await ringDueBells(yesterday, now);
  const doc = await ringDueBells(today, now);
  const dayNumber = dayNumberOf(today, await firstDay(today));
  const postId = await ensureDailyPost(today, dayNumber, now, makePost);
  return { dayKey: today, bellsRung: doc.bellsRung, postId };
};

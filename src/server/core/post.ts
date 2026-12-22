import { reddit, redis } from '@devvit/web/server';

import { dailySetup } from '../../shared/daily';
import { keys } from './store';

/** Makes the day's post and returns its id. Passed in, so tests need no Reddit. */
export type PostMaker = (
  dayKey: string,
  dayNumber: number
) => Promise<{ id: string }>;

const CLAIM = 'creating:';
/** A claim older than this was abandoned: its request died before finishing. */
const CLAIM_MS = 120_000;

export const createDailyPost: PostMaker = async (dayKey, dayNumber) => {
  const names = dailySetup(dayKey).animals.map((animal) => animal.name);
  return await reddit.submitCustomPost({
    title: `Sadari, day ${dayNumber}: ${names.join(', ')}. One ladder, one rope each.`,
    postData: { dayKey, dayNumber },
    textFallback: {
      text:
        'Sadari is a ladder the whole community shares. Each animal walks down from the top and ' +
        'crosses every rope it meets. You get one rope a day to change where yours lands. ' +
        'Open this post in the Reddit app or on new Reddit to play.',
    },
  });
};

/**
 * Makes sure the day has its post, making it at most once however many
 * times and from however many requests this is called. Returns the post id,
 * or `null` while another request is in the middle of making it.
 */
export const ensureDailyPost = async (
  dayKey: string,
  dayNumber: number,
  now: number,
  make: PostMaker
): Promise<string | null> => {
  const claim = `${CLAIM}${now}`;
  const claimed = (await redis.hSetNX(keys.posts, dayKey, claim)) > 0;
  if (!claimed) {
    const current = await redis.hGet(keys.posts, dayKey);
    if (current && !current.startsWith(CLAIM)) return current;
    const claimedAt = Number(current?.slice(CLAIM.length) ?? 0);
    if (now - claimedAt < CLAIM_MS) return null;
    await redis.hSet(keys.posts, { [dayKey]: claim });
  }
  try {
    const post = await make(dayKey, dayNumber);
    await redis.hSet(keys.posts, { [dayKey]: post.id });
    return post.id;
  } catch (error) {
    // Let the next bell try again.
    await redis.hDel(keys.posts, [dayKey]);
    throw error;
  }
};

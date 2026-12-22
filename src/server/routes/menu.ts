import { context } from '@devvit/web/server';
import type { UiResponse } from '@devvit/web/shared';
import { Hono } from 'hono';

import { createDailyPost } from '../core/post';
import { tick } from '../core/tick';

export const menu = new Hono();

// A moderator's way to do by hand what the hourly task does: catch up on
// bells, and make today's post if it is missing. Safe to press any time.
menu.post('/today', async (c) => {
  try {
    const { postId } = await tick(Date.now(), createDailyPost);
    if (!postId) {
      return c.json<UiResponse>(
        { showToast: 'Today’s ladder is being posted. Try again in a minute.' },
        200
      );
    }
    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${postId}`,
      },
      200
    );
  } catch (error) {
    console.error('Menu action failed:', error);
    return c.json<UiResponse>(
      { showToast: 'Could not open today’s ladder.' },
      400
    );
  }
});

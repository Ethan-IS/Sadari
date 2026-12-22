import type { TriggerResponse } from '@devvit/web/shared';
import { Hono, type Context } from 'hono';

import { createDailyPost } from '../core/post';
import { tick } from '../core/tick';

export const triggers = new Hono();

// On install and on every upgrade: open today and post it, without waiting
// for the next hour to come round.
const start = async (c: Context) => {
  try {
    const report = await tick(Date.now(), createDailyPost);
    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Ladder ${report.dayKey} is open (post ${report.postId}).`,
      },
      200
    );
  } catch (error) {
    console.error('Start-up tick failed:', error);
    return c.json<TriggerResponse>(
      { status: 'error', message: 'Could not open the ladder.' },
      400
    );
  }
};

triggers.post('/on-app-install', start);
triggers.post('/on-app-upgrade', start);

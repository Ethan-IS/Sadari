import { Hono } from 'hono';

import { createDailyPost } from '../core/post';
import { tick } from '../core/tick';

export const scheduler = new Hono();

// Runs at the top of every hour (see `scheduler.tasks` in devvit.json).
scheduler.post('/tick', async (c) => {
  try {
    const report = await tick(Date.now(), createDailyPost);
    console.log(
      `Tick: ${report.dayKey}, bell ${report.bellsRung}, post ${report.postId}`
    );
    return c.json({ status: 'ok' }, 200);
  } catch (error) {
    console.error('Tick failed:', error);
    return c.json({ status: 'error' }, 500);
  }
});

import { context } from '@devvit/web/server';
import { Hono } from 'hono';

import type {
  GameState,
  Leaderboard,
  RungRequest,
  RungResponse,
  RungStatus,
} from '../../shared/protocol';
import { leaderboardFor, placeRung, stateFor, type Player } from '../core/play';

type ErrorResponse = { status: 'error'; message: string };

export const api = new Hono();

/** The person asking, or `null` if they are not logged in to Reddit. */
const playerOf = (): Player | null =>
  context.userId
    ? { userId: context.userId, username: context.username ?? 'someone' }
    : null;

const asRung = (body: unknown): RungRequest | null => {
  if (typeof body !== 'object' || body === null) return null;
  if (!('row' in body) || !('col' in body) || !('basedOnSeq' in body))
    return null;
  const { row, col, basedOnSeq } = body;
  if (
    typeof row !== 'number' ||
    typeof col !== 'number' ||
    typeof basedOnSeq !== 'number'
  ) {
    return null;
  }
  const dayKey = 'dayKey' in body ? body.dayKey : undefined;
  if (dayKey !== undefined && typeof dayKey !== 'string') return null;
  return { row, col, basedOnSeq, dayKey };
};

/** Refusals are answers, not failures: each carries the current ladder. */
const HTTP_STATUS: Record<RungStatus, 200 | 401 | 403 | 409 | 422> = {
  ok: 200,
  loggedOut: 401,
  already: 403,
  stale: 409,
  illegal: 422,
};

api.get('/state', async (c) => {
  try {
    return c.json<GameState>(await stateFor(playerOf(), Date.now()));
  } catch (error) {
    console.error('GET /api/state failed:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not load the ladder.' },
      500
    );
  }
});

api.post('/rung', async (c) => {
  try {
    const body: unknown = await c.req.json().catch(() => null);
    const request = asRung(body);
    const now = Date.now();
    if (!request) {
      const state = await stateFor(playerOf(), now);
      return c.json<RungResponse>({ status: 'illegal', state }, 422);
    }
    const answer = await placeRung(playerOf(), request, now);
    return c.json<RungResponse>(answer, HTTP_STATUS[answer.status]);
  } catch (error) {
    console.error('POST /api/rung failed:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not tie the rope.' },
      500
    );
  }
});

api.get('/leaderboard', async (c) => {
  try {
    return c.json<Leaderboard>(await leaderboardFor(playerOf(), Date.now()));
  } catch (error) {
    console.error('GET /api/leaderboard failed:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Could not load the table.' },
      500
    );
  }
});

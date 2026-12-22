import type {
  GameState,
  Leaderboard,
  RungRequest,
  RungResponse,
} from '../../shared/protocol';

/** Everything the game screen needs from a server. */
export type Backend = {
  load: () => Promise<GameState>;
  place: (move: RungRequest & { dayKey: string }) => Promise<RungResponse>;
  leaderboard: () => Promise<Leaderboard>;
};

export const httpBackend: Backend = {
  load: async () => {
    const res = await fetch('/api/state');
    if (!res.ok) throw new Error(`GET /api/state: ${res.status}`);
    const state: GameState = await res.json();
    return state;
  },
  place: async (move) => {
    const res = await fetch('/api/rung', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(move),
    });
    // Refusals (already moved, stale board, logged out) come back as 4xx with
    // the same body shape, so only a missing body is a failure.
    if (res.status >= 500) throw new Error(`POST /api/rung: ${res.status}`);
    const answer: RungResponse = await res.json();
    return answer;
  },
  leaderboard: async () => {
    const res = await fetch('/api/leaderboard');
    if (!res.ok) throw new Error(`GET /api/leaderboard: ${res.status}`);
    const table: Leaderboard = await res.json();
    return table;
  },
};

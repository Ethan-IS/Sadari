// Server tests only. They run against Devvit's in-memory stand-ins for Redis
// and the rest (see @devvit/test). The pure rules in src/shared are tested
// with node:test (`npm run test:unit`).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/server/**/*.spec.ts'],
  },
});

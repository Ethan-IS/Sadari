You are writing a Devvit web application that will be executed on Reddit.com.

## Tech Stack

- **Frontend**: React 19, Tailwind CSS 4, Vite
- **Backend**: Node.js serverless environment (Devvit), Hono, Redis
- **Communication**: JSON over `fetch`. The request and response types are in `src/shared/protocol.ts`

## Layout & Architecture

- `/src/server`: **Backend Code**. This runs in a secure, serverless environment.
  - `index.ts`: Main server entry point (Hono app).
  - `routes/api.ts`: What the client calls (`/api/*`).
  - `routes/{menu,scheduler,triggers}.ts`: What Devvit calls (`/internal/*`).
  - `core/`: The day, turns, bells and posts. `core/store.ts` lists every Redis key.
  - Access `redis`, `reddit`, and `context` here via `@devvit/web/server`.
- `/src/client`: **Frontend Code**. This is executed inside of an iFrame on reddit.com
  - To add an entrypoint, create a HTML file and add to the mapping inside of `devvit.json`
  - Entrypoints:
    - `game.html`: The main React entry point (Expanded View).
    - `splash.html`: The initial React entry point (Inline View). This will be shown in the reddit.com feed. Please keep it fast and keep heavy dependencies inside of `game.html`
    - `proto.html`: The local prototype (`npm run proto`). Not in `devvit.json` and not part of the Reddit build.
- `/src/shared`: **Shared Code**. The game rules, used by both the client and server. Keep it free of input and output.

See `docs/architecture.md` for the request flow, Redis keys and concurrency rules.

## Frontend

### Rules

- Instead of `window.location` or `window.assign`, use `navigateTo` from `@devvit/web/client`

### Limitations

- `window.alert`: Use `showToast` or `showForm` from `@devvit/web/client`
- File downloads: Use clipboard API with `showToast` to confirm
- Geolocation, camera, microphone, and notifications web APIs: No alternatives
- Inline script tags inside of `html` files: Use a script tag and separate js/ts file

## Commands

- `npm run test:types`: Check typescript types
- `npm run lint`: Check the linter
- `npm test`: Run all tests
- `node --test src/shared/ladder.test.ts`: Run one rule test file (`*.test.ts`)
- `npm run test:server -- -t "part of a test name"`: Run matching server tests (`*.spec.ts`)
- `npm run proto`: Run the game in a browser without Reddit

## Code Style

- Prefer type aliases over interfaces when writing typescript
- Prefer named exports over default exports
- Never cast typescript types

## Global Rules

- You may find code that references blocks or `@devvit/public-api` while building a feature. Do NOT use this code as this project is configured to use Devvit web only.
- Whenever you add an endpoint for a new menu item action, ensure that you've added the corresponding mapping to `devvit.json` so that it is properly registered

Docs: https://developers.reddit.com/docs/llms.txt.

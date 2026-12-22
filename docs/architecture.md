# Architecture

How Sadari works inside, for people changing the code. The rules from a player's
side are in the [README](../README.md).

## The parts

```mermaid
flowchart LR
  Card[Feed card<br/>src/client/splash] -- opens --> Game[Full game<br/>src/client/game]
  Card -- GET /api/state --> Api
  Game -- GET /api/state<br/>GET /api/leaderboard<br/>POST /api/rung --> Api[routes/api.ts]
  Cron[Hourly task] --> Tick
  Install[Install or upgrade] --> Tick
  Menu[Moderator menu] --> Tick[core/tick.ts]
  Api --> Core[core/play.ts and core/day.ts]
  Tick --> Core
  Core <--> Redis[(Redis, one per community)]
  Tick -- one post a day --> Reddit
  Rules[src/shared] -.-> Game
  Rules -.-> Core
```

The server decides every move. The client runs the same rule code from
`src/shared` to draw walks, mark open spots and word its hints, but its answers
are never trusted.

## What comes from the date

`dailySetup` in `src/shared/daily.ts` turns a UTC date such as `2026-12-04` into
the six animals, the place under each line and the nine opening ropes. It uses
integer arithmetic only, so the client and server always agree. None of this is
stored.

- The animal a player rides is a hash of the date and their user ID.
- The goblin's spot after a bell is fixed by the date, the hour and the ladder at
  that moment.

Someone who reads this code can work out a future day's animals and opening
ladder. That is by design, and it gives no advantage: a rope is judged only
against the shared ladder as it stands when it is tied. The best spots can also be
worked out from what the client receives, so stars are not proof of skill.

## API

All bodies are JSON. The types are in `src/shared/protocol.ts`. Who is asking
comes from Devvit's request context, never from the request body.

| Endpoint               | Answer                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| `GET /api/state`       | `GameState`: the ladder, today's points, yesterday's winner, and the asking player's animal, result and streak |
| `GET /api/leaderboard` | `Leaderboard`: the ten players with the most stars this week, and the asking player's own place                |
| `POST /api/rung`       | `RungResponse`: a status and the current `GameState`                                                           |

`POST /api/rung` takes `{ row, col, basedOnSeq, dayKey? }`. `basedOnSeq` is the
number of the newest rope the player could see.

| Code | `status`    | Meaning                                                                     |
| ---- | ----------- | --------------------------------------------------------------------------- |
| 200  | `ok`        | The rope is tied                                                            |
| 401  | `loggedOut` | Nobody is logged in                                                         |
| 403  | `already`   | This player has had today's turn                                            |
| 409  | `stale`     | The ladder or the day changed since the player looked. The turn is not used |
| 422  | `illegal`   | The spot is not open, or the body is malformed                              |

A server failure is a 500 with `{ status: 'error', message }`. The message is a
fixed sentence. Details go to the server log only.

Devvit calls these, as mapped in `devvit.json`. All of them run `tick`:

| Endpoint                                                   | When                                                |
| ---------------------------------------------------------- | --------------------------------------------------- |
| `POST /internal/scheduler/tick`                            | Every hour, on the hour                             |
| `POST /internal/triggers/on-app-install`, `on-app-upgrade` | After an install or upgrade                         |
| `POST /internal/menu/today`                                | A moderator chooses **Sadari: open today's ladder** |

These handlers do not check the caller themselves. They rely on Devvit to
limit who can reach them, and on `tick` being harmless to repeat.

## Redis keys

Each community that installs the app has its own storage.

| Key                | Type          | Holds                                                            | Expires |
| ------------------ | ------------- | ---------------------------------------------------------------- | ------- |
| `day:{date}`       | string (JSON) | Ropes, oldest first, with who tied each; bell points; bells rung | 30 days |
| `day:{date}:moves` | hash          | User ID → that player's result                                   | 30 days |
| `user:{id}`        | hash          | Username, last day played, streak                                | 30 days |
| `lb:week:{monday}` | sorted set    | Username → stars this week                                       | 30 days |
| `meta`             | hash          | `firstDay`, from which day numbers count                         | Never   |
| `posts`            | hash          | Date → that day's post ID                                        | Never   |

The 30 days start again each time a key is written. A new key that names a
player must expire too; the server test "what names a player is set to expire"
covers the current four.

## Tying a rope

`placeRung` in `src/server/core/play.ts`:

1. Ring any bells that are due.
2. `watch` the day's key and read the ladder.
3. Stop if the player has already played, if `basedOnSeq` is not the newest rope,
   or if the spot is not open.
4. Judge the rope, then write the new ladder and the player's result in one
   transaction. The result carries a stamp unique to this request.
5. Read the result back. If the stamp is ours, the rope is tied: record the
   streak and stars. If not, another write got in first, so start again from
   step 2, up to three tries.

Step 5 reads back instead of trusting what `exec` returns, because how a dropped
transaction is reported was not consistent between Devvit's documentation and its
types. Streak and stars are written after the transaction. If that write fails,
the rope still counts and the failure is logged.

## Bells, days and posts

- **Bells.** The number of bells rung is stored with the ladder. `ringDueBells`
  rings those missing between that number and the hours since midnight UTC, one
  after another. The hourly task and every request call it, so a late, repeated
  or missed task leaves the same result.
- **End of a day.** The 24th bell rings at the next midnight. `tick` finishes
  yesterday before it opens today.
- **Posts.** `ensureDailyPost` claims the date in `posts` before it creates the
  post, so two calls do not make two. If Reddit refuses the post the claim is
  removed and the next tick tries again. A claim left by a request that died is
  taken over after two minutes.

## The client

- The game asks for the state again every 20 seconds while it is visible, and just
  after each bell. The feed card does so every 45 seconds, and when it gets focus
  back.
- `isOlderSnapshot` in `src/shared/round.ts` drops a slow answer that would
  replace a newer ladder.
- `Backend` in `src/client/backend/backend.ts` is the only way the screens reach a
  server. `httpBackend` is the real one. `createLocalBackend` is the prototype's,
  and calls the same judging code.

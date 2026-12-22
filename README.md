# Sadari

Sadari is a daily game for a whole community, played on one shared ladder.
Six animals walk down six lines and cross every rope they meet. Each player gets
one rope a day to change where their animal lands. The ladder belongs to
everyone, so the rope you tie stays there for the next player to deal with.

The name is Korean. _Sadari-tagi_ ("ladder climbing") is the paper game people
in Korea use to decide who pays for coffee. Japan knows it as _amidakuji_.

A turn is one move. A new ladder is posted every day.

| Reading the ladder                                                                                          | After your turn                                                                                          |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| ![The ladder with the leading route traced as a dashed line](docs/submission/media/02-trace-the-ladder.jpg) | ![The result card: Pig climbs from 4th to 2nd for three stars](docs/submission/media/04-turn-result.jpg) |

Sadari was made for a Reddit hackathon and runs inside Reddit posts. The demo
community is [r/sadariplaytest](https://www.reddit.com/r/sadariplaytest/). To try
the game without Reddit, run the [local prototype](#try-it-without-reddit).

**Contents:** [How to play](#how-to-play) · [For moderators](#for-moderators) ·
[What Sadari stores](#what-sadari-stores) · [How it is built](#how-it-is-built) ·
[Development](#development) · [Deployment](#deployment) · [License](#license)

## How to play

1. Open the day's Sadari post. The card in the feed shows today's ladder and
   the animal you ride today.
2. Press **Tie today's rope** to open the full game.
3. Tap an animal to watch it walk. It goes down its line and crosses every rope
   it meets. The number at the bottom is the place it lands in, 1st to 6th.
   **Trace 1st** draws a dashed line along the current leading route. If your
   animal already leads, **Trace 2nd** shows the runner-up's route.
4. Tap a dot between two lines to choose where your rope goes, then press
   **Tie the rope**. Read the current paths to plan your move. If someone changes
   the ladder while you are choosing, look again and pick a fresh spot.
5. Your animal walks the new ladder and you get one to three stars. The result
   also shows which other animal moved the most and what your animal would earn
   at the next bell if it holds its place.

You can play without a mouse or touch screen: Tab moves through the animals and
the open spots, Enter chooses.

### The rules in full

- **One ladder.** Six lines, fourteen rows. Everyone in the community sees and
  changes the same one.
- **One animal.** Each day you are dealt one of that day's six animals, picked
  from the twelve zodiac animals. Everyone dealt the same animal is on the same
  side for the day.
- **One rope a day.** A rope fits on any open spot with no rope directly to its
  left or right.
- **Old ropes snap.** The ladder holds 24 ropes. Tying the 25th snaps the oldest
  one, which can move animals that neither of you touched. The rope that will
  snap next is drawn frayed.
- **Stars.** Three stars if your animal ends in the best place any single rope
  could have reached at that moment, two if it is one place short, one
  otherwise. Stars compare you with what was possible on your turn, so arriving
  late or being dealt a slow animal does not count against you.
- **The bell.** Every hour a bell rings. The animals standing 1st, 2nd and 3rd
  at that moment score 3, 2 and 1 points. After 24 bells, the animal with the
  most points takes the day.
- **The goblin.** After every bell a goblin ties one rope of its own. The ladder
  keeps changing even when the community is quiet.
- **A new day.** Days change at 00:00 UTC. Each day has its own post, a new set
  of animals and a new ladder with nine ropes already on it. An older post
  opens today's ladder too, not the ladder of the day it was made.

### Standings

The **Standings** button shows today's bell points for each animal, which animal
took yesterday, the ten players with the most stars this week, and how many days
in a row you have played.

After your turn, **Copy for comments** puts one line on your clipboard, for
example `Sadari day 2 · 🐲 Dragon 4th → 2nd ★★★ · Dog 2nd → 4th`.
Paste it into the comments to compare turns with the community.

### Without an account

Logged-out visitors can open the ladder and watch any animal walk. Tying a rope
needs an account, because the game has to remember that you have had your turn.
The game shows a **Log in to play** button instead of the rope controls.

## For moderators

Sadari has nothing to configure.

1. Install the app in your community.
2. The app opens that day's ladder and posts it straight away.
3. From then on it runs itself. Once an hour it rings the bell, and at
   00:00 UTC it makes the new day's post. If an hour is missed, the next one
   catches up.

If a day's post is ever missing, open the community's menu and choose
**Sadari: open today's ladder**. Only moderators see this item. It catches up on
any bells that are due, makes today's post if there isn't one, and takes you to
it. It is safe to press at any time: a day that already has a post does not get
a second one.

Posts are made by the app's own account, one per day.

## What Sadari stores

Everything is kept in the app's own storage on Reddit, separately for each
community that installs it. Nothing is sent anywhere else.

| What                                                        | Why                                                                                | Who can see it                                |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------- |
| Your Reddit user ID with the rope you tied and its result   | So you get one rope a day and can see your result again                            | Only you                                      |
| Your username on each rope you tied                         | The game marks your rope, and shows who tied the latest one (`u/name tied a rope`) | Everyone who opens the game, logged in or not |
| Your username and star total for the week                   | The weekly table in Standings                                                      | Everyone who opens the game, logged in or not |
| Your user ID with your username, last day played and streak | The "days in a row" count                                                          | Only you                                      |

Every record that names a player is deleted automatically 30 days after it was
last written. There is no button to delete a record sooner, and the app does not
react to a Reddit account being deleted: those records go when the 30 days are
up. The app also keeps two records that name nobody and do not expire: the date
of the community's first ladder, and the ID of each day's post.

Sadari has no text entry, no purchases and no links out of Reddit.

## Reporting a problem

Message the moderators of the community where you are playing (modmail). In the
demo community that reaches the developer directly. It helps to say which day's
post you were on and what the screen showed.

## How it is built

Sadari is a Devvit Web app.

- **Post.** Each day is a custom post with two views: a card that sits in the
  feed (`src/client/splash`) and the full game that opens from it
  (`src/client/game`). Both are React, drawn as SVG.
- **Rules.** One module (`src/shared`) traces walks, decides which spots are
  open and scores a rope. The server and the screen run the same code, so what
  you are shown is what the server judged.
- **Server.** A small Hono server (`src/server`) keeps each day's ladder in
  Redis. A rope is written inside a watched transaction and then read back, so
  two players tying at the same instant cannot overwrite each other. The one
  who lost the race is told the ladder changed and is asked to look again.
- **Clock.** A scheduled task runs every hour. It rings the bells that are due,
  finishes yesterday if it was left short, and makes today's post. Running it
  late, twice or not at all for an hour leaves the day in the same state.
- **Daily content.** The animals, the order of the places and the nine opening
  ropes all come from the date, so every community gets the same starting
  ladder on the same day and nobody has to prepare anything.

The request flow, the Redis keys, the API and the reasoning behind the
concurrency rules are in [docs/architecture.md](docs/architecture.md).

### Project structure

| Path                 | What is there                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------- |
| `devvit.json`        | App name, post entry points, permissions, the hourly task, triggers and the moderator menu  |
| `src/shared`         | The rules, with no input or output: walking, legal spots, scoring, daily content, API types |
| `src/server`         | The Hono server: `routes` answers requests, `core` keeps the day, the turns and the posts   |
| `src/client/splash`  | The card in the feed                                                                        |
| `src/client/game`    | The full game                                                                               |
| `src/client/backend` | The real HTTP client, and the stand-in server the prototype uses                            |
| `src/client/proto`   | The prototype page. Not part of the Reddit build                                            |
| `tools`              | TypeScript settings for each part                                                           |
| `docs`               | [Architecture](docs/architecture.md), and working papers from the hackathon in Korean       |

The papers in `docs/implementation`, `docs/research` and `docs/submission` are
records from December 2026. Where they differ from the code, the code is right.

## Development

Requires Node.js 24 or newer (`.nvmrc` names the version used). Nothing in this
section needs a Reddit account, a key or an `.env` file.

```bash
npm install
npm test
```

Use `npm install`, not `npm ci`: the committed lock file is missing two optional
packages, so `npm ci` stops with an error. `npm install` fills them in and leaves
`package-lock.json` changed.

### Try it without Reddit

```bash
npm run proto
```

Then open <http://localhost:5180/proto.html>. This is the real game screen
against a stand-in server that lives in the page, with bots for company. A
reload starts it over. The dev server also listens on your local network, so a
phone on the same Wi-Fi can open it. Stop it when you are done.

The strip of controls at the top reaches things that are slow to reach in real
time: skip an hour, switch player, start a new day, log out, go offline, have
someone else tie a rope while you are choosing, or show the feed card.

### Commands

| Command               | What it does                                                         |
| --------------------- | -------------------------------------------------------------------- |
| `npm run proto`       | Runs the prototype on port 5180                                      |
| `npm test`            | Runs both sets of tests below                                        |
| `npm run test:unit`   | Rule tests in `src/shared` (Node's own test runner)                  |
| `npm run test:server` | Server tests in `src/server` (Vitest, with Devvit's in-memory Redis) |
| `npm run test:types`  | Type check                                                           |
| `npm run lint`        | Lint                                                                 |
| `npm run build`       | Builds the Reddit app into `dist/client` and `dist/server`           |
| `npm run proto:build` | Builds the prototype as static files into `dist/proto`               |
| `npm run prettier`    | Formats every file in place                                          |

The in-memory Redis does not drop a transaction when a watched key changes, so
the server tests imitate a lost write. They do not show how real Redis behaves
when two players tie at once.

## Deployment

These commands need a Reddit account and change things on Reddit.

| Command          | What it does                                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `npm run login`  | Signs the Devvit command line in to Reddit                                                                                  |
| `npm run dev`    | Starts a playtest: installs the app in the community named by `dev.subreddit` in `devvit.json`, and again after each change |
| `npm run deploy` | Type check, lint, then `devvit upload`, which builds the app and uploads a new version                                      |
| `npm run launch` | Switched off on purpose. It prints a message and fails                                                                      |

To run your own copy, change `name` and `dev.subreddit` in `devvit.json` first.
The values there belong to the original app. An uploaded app that Reddit has not
reviewed is visible only to its owner and installs only in communities with
fewer than 200 members.

Installing or upgrading the app opens the day's ladder and posts it at once.
There are no secrets to set: the app uses only Devvit's own Redis and Reddit
access.

## License

BSD-3-Clause. See [LICENSE](LICENSE). The project started from Reddit's
[devvit-template-react](https://github.com/reddit/devvit-template-react), so that
file keeps the template's copyright notice next to InnoSquad's. The animal portraits were made
with AI image tools.

# Sadari

Sadari is a daily game for a whole community, played on one shared ladder.
Six animals walk down six lines and cross every rope they meet. Each player gets
one rope a day to change where their animal lands. The ladder belongs to
everyone, so the rope you tie stays there for the next player to deal with.

The name is Korean. _Sadari-tagi_ ("ladder climbing") is the paper game people
in Korea use to decide who pays for coffee. Japan knows it as _amidakuji_.

A turn is one move. A new ladder is posted every day.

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
  of animals and a new ladder with nine ropes already on it.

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

| What                                      | Why                                                          | Kept for                     |
| ----------------------------------------- | ------------------------------------------------------------ | ---------------------------- |
| Your Reddit user ID and the rope you tied | So you get one rope a day and can see your result again      | 30 days                      |
| Your username on the ropes you tied       | So the game can mark which rope is yours                     | 30 days                      |
| Your username and star total              | The weekly table in Standings, visible to everyone who plays | 30 days                      |
| Your last day played and streak           | The "days in a row" count                                    | 30 days after your last turn |

Every record that names a player expires on its own after 30 days. Sadari has no
text entry, no purchases and no links out of Reddit.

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

### Working on it

Requires Node.js 24 or newer.

| Command              | What it does                                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `npm install`        | Installs dependencies                                                                                                 |
| `npm run proto`      | Runs the game in a browser against a stand-in server, at `http://localhost:5180/proto.html`. No Reddit account needed |
| `npm test`           | Runs the rule tests and the server tests                                                                              |
| `npm run test:types` | Type check                                                                                                            |
| `npm run lint`       | Lint                                                                                                                  |
| `npm run login`      | Signs the Devvit command line in to Reddit                                                                            |
| `npm run dev`        | Uploads a test build and starts a playtest in your test community                                                     |
| `npm run deploy`     | Type check, lint, then upload a new version                                                                           |

The prototype page has a strip of controls for trying things that are slow to
reach in real time: skip an hour, switch player, start a new day, log out, go
offline, or have someone else tie a rope while you are choosing.

## License

BSD-3-Clause. See [LICENSE](LICENSE).

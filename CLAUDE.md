# bored_game

A browser board game page, hosted on GitHub Pages at https://lagged5443.github.io/bored_game/. It holds one game today, **Tideline**. More board games may be added to this page later, so keep new work easy to share or separate by game.

## Commands

    npm start                  # http://localhost:8080 (needs python3)
    npm test                   # rules simulation, past games, syncing and the online table, then difficulty checks (about 20 s)
    node test/simulate.js      # rules only, about 1 s

There is no build step and there are no npm dependencies. Browser play is not covered by `npm test`, so check UI changes in a real browser.

## Constraints

- Static files only: GitHub Pages has no server. Accounts use Firebase from the browser (free plan, so no Cloud Functions). Anything pushed to `main` goes live.
- Use relative paths (`js/ui.js`, not `/js/ui.js`). The site is served from `/bored_game/`, so root paths work on localhost and break live.
- Plain ES modules. Third-party code goes in `vendor/` with its licence.
- Games must be original: own name, theme, cards, art and rules text. Taking inspiration from a genre or mechanic is fine; copying a published game's content is not.

## Tideline: where things are

| File | Role |
|---|---|
| `js/data.js` | Cards, zones, goals, notes and tuning numbers |
| `js/engine.js` | Rules. No DOM. Asks an "agent" for every choice |
| `js/bot.js` | Easy, medium and hard computer agents |
| `js/ui.js` | Rendering, input, running a game, online lobby |
| `js/board.js` | How zones and settled creatures look. Used by the game and the rules card's example shore |
| `js/motion.js` | Animations |
| `js/online.js` | WebRTC host and guest, message checks, hiding secrets |
| `js/history.js` | Stores finished games on the device. Shared by all games, knows none of them |
| `js/record.js` | Turns a finished Tideline game into a history record and back |
| `js/account.js` | Accounts and stored games on Firebase. No DOM. Shared by all games |
| `js/account-ui.js` | The account dialog. Shared by all games |
| `js/sync.js` | Keeps a signed-in person's games level between device and account. Shared by all games |
| `firestore.rules` | Who may read and write what. Published by hand in the Firebase console |
| `js/config.js` | PeerJS server options, Firebase project |
| `js/art.js` | Creatures and food icons, drawn as SVG in code |
| `js/shore-scene.js` | The beach behind the home screen |
| `js/table.js` | The four seats on the home screen, for the host and for guests |
| `js/tutorial.js`, `js/rules.js` | Guided first game, rules card |

## Things to keep true

- **Card text comes from the power spec** through `powerText()`. Never write card text by hand. A new power op needs a case in `powerText()`, an entry in `EFFECT_OF`, in `power()` in the engine, and in `WORTH` in the bot.
- **Card ids are array positions** in `data.js`. Add cards at the end: reordering breaks saved games and the tutorial's fixed hands. A card's last column is the fewest players it is used with; `deckFor()` picks the deck, so do not assume every card is in play.
- **Game state is plain JSON**, including the random number state. Saving, resuming, online sync and the hard bot all copy it. Use the engine's `rand(S)` for rules, not `Math.random()`.
- **The host's browser runs online games.** Guests only receive states. Any new secret must be removed in `hideFrom()`, and any new state field a guest needs must be added to `checkState()`, or it is dropped.
- **The home screen is the lobby.** Inviting a friend opens the room at once, and guests see the table (`checkTable()`) before they sit. Empty seats close up when the game starts, so `net.begin()` renumbers them. Leaving a new table frees the seat; a reload or a saved game keeps it.
- **Do not trust network data.** Check guest moves with `legal()`, check host messages in `online.js`, and pass names and messages through `esc()` before putting them in HTML.
- **Animations compare the table before and after a redraw**, finding elements by `data-at`. Keep those attributes when changing markup, and respect reduced motion.
- **Past games must keep opening.** Records hold a `checkState()` table plus the scores it ended with. If a change makes old tables fail that check, bump `v` in `record.js` and keep reading the old form.
- **`firestore.rules` is the only thing protecting accounts.** The Firebase config is public. Test rule changes with the Firebase emulator, and publish them before pushing code that needs them: a push does not update them.
- **Playing needs an account.** `requireAccount()` holds the home screen until someone signs in, but never interrupts a game in progress. This is a browser check only: hosts do not verify who joins. Someone already signed in can still play if Firebase is unreachable. Games finished before accounts were required stay in the device list until the person adds them.
- Hard must not use hidden cards: `imagine()` deals them out afresh.
- When rules change, update `rules.js` and `tutorial.js` too.

## Adding another board game

None of this exists yet; it is the intended direction.

- Give each game its own folder, such as `games/<name>/`, with its own data, engine, UI and tests. Move Tideline into the same layout when the second game arrives, not before.
- Turn the root `index.html` into a page for choosing a game.
- Keep old invite links working: they look like `/?join=CODE` and currently open Tideline.
- Give each game its own `localStorage` keys and online room prefix. Tideline uses `slack-water-save`, `slack-water-seat-*` and `slack-water-`. Those date from its old name, Slack Water; keep them, because renaming them loses saved games.
- Add the game's name to `GAMES` in `account.js`, or deleting an account leaves its games behind.
- Past games: call `gameHistory('<name>')` and write that game's own version of `record.js`. The stored fields a list needs (`game`, `at`, `players`, `you`) are the same for every game.
- Share code only once two games need it. Likely candidates are `online.js` (its transport half is generic, its state checks are not), dialogs and the seat setup form.
- Each game needs a tutorial, a rules card and a headless simulation test, and `npm test` should run them all.

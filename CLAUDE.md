# bored_game

A page of browser games, hosted on GitHub Pages at https://lagged5443.github.io/bored_game/: **Tideline** (a board game), **Rack Poker** (online hold'em) and **Blackjack** (against the computer). Each game has its own folder in `games/`. The root page is for choosing one. Poker and blackjack use **Quantabucks**, play money kept in the account.

## Commands

    npm start                  # http://localhost:8080 (needs python3)
    npm test                   # every game's rules, past games, syncing, the wallet and the online table, then difficulty checks (about 25 s)
    node games/tideline/test/simulate.js   # one game's rules, about 1 s. Blackjack and poker have the same file

There is no build step and there are no npm dependencies. Browser play is not covered by `npm test`, so check UI changes in a real browser.

## Constraints

- Static files only: GitHub Pages has no server. Accounts use Firebase from the browser (free plan, so no Cloud Functions). Anything pushed to `main` goes live.
- Use relative paths (`../../js/site.js`, not `/js/site.js`). The site is served from `/bored_game/`, so root paths work on localhost and break live.
- Plain ES modules. Third-party code goes in `vendor/` with its licence.
- Games must be original: own name, theme, cards, art and rules text. Taking inspiration from a genre or mechanic is fine; copying a published game's content is not. Poker and blackjack are public rules, so their deck, art and text are our own.

## Shared by every game: `js/` and `css/`

| File | Role |
|---|---|
| `js/home.js`, `css/games.css` | The page for choosing a game: a cupboard of boxes, and the one you pulled out |
| `js/site.js` | Start-up for a page (`initSite`), the balance, messages, `gamePlayed()` |
| `js/wallet.js` | Quantabucks: bets, payouts, the daily bonus |
| `js/cards.js` | The 52-card server rack deck, its art and shuffling |
| `js/chips.js` | Bets as piles of chips, drawn as SVG in code |
| `js/sound.js` | Sound effects made in code, playing them, and the ones both card games use |
| `js/rooms.js` | WebRTC host and guest. Knows no game |
| `js/people.js`, `js/people-ui.js` | Who's online, hiding, and invitations to a table |
| `js/history.js` | Stores finished games on the device |
| `js/account.js` | Accounts and stored games on Firebase. No DOM |
| `js/account-ui.js` | The account dialog |
| `js/sync.js` | Keeps a signed-in person's games level between device and account |
| `js/config.js` | PeerJS server options, Firebase project |
| `css/site.css` | Base styles and dialogs |
| `css/table.css` | What the two card tables share |
| `firestore.rules` | Who may read and write what. Published by hand in the Firebase console |

## Tideline: `games/tideline/`

| File | Role |
|---|---|
| `data.js` | Cards, zones, goals, notes and tuning numbers |
| `engine.js` | Rules. No DOM. Asks an "agent" for every choice |
| `bot.js` | Easy, medium and hard computer agents |
| `ui.js` | Rendering, input, running a game, online lobby |
| `board.js` | How zones and settled creatures look. Used by the game and the rules card's example shore |
| `motion.js` | Animations, and when each sound plays |
| `sound.js` | The game’s own sounds, and `heard()`: which ones to play between two states. No DOM |
| `fit.js` | Scales the game to the window (`--fit`) |
| `online.js` | Message checks, hiding secrets |
| `record.js` | Turns a finished game into a history record and back |
| `art.js` | Creatures and food icons, drawn as SVG in code |
| `shore-scene.js` | The beach behind the home screen |
| `table.js` | The four seats on the home screen, for the host and for guests |
| `tutorial.js`, `rules.js` | Guided first game, rules card |

## Rack Poker and Blackjack: `games/poker/`, `games/blackjack/`

| File | Role |
|---|---|
| `engine.js` | Rules. No DOM and no wallet |
| `ui.js` | Drawing, input, the wallet, the rules card. Poker's also has the lobby, hosting and joining |
| `tutorial.js` | A practice hand with fixed cards and no Quantabucks |
| `sound.js` | The game’s own sound effects, added to the shared ones. The Mute button is remembered on the device, for each game |
| `blackjack/table.js` | The chip tray and card shoe on the blackjack table, drawn as SVG in code |
| `poker/racks.js` | The server room, the racks for choosing stakes and the table top, drawn as SVG in code |
| `poker/effects.js` | Works out what just happened from two views of the table, and when it is shown and heard. No DOM |
| `poker/motion.js` | Moves the cards and chips for it |
| `poker/host.js` | Runs a table: dealing, turn clocks, people coming and going. No DOM and no network |
| `poker/online.js` | What each person may see, and checks on everything received |

## Things to keep true: Quantabucks and card tables

- **Results are reported by the player's own browser.** There is no server, so `firestore.rules` holds only what it can check: 1,000,000 to begin with, 100,000 once per UTC day, no overspending, no wallet reset, and blackjack paying at most 5 to 2 of the stake. Someone with developer tools can still cheat. Never attach real value to Quantabucks.
- **Every wallet step must be safe to repeat.** A stake is held in the wallet as `{ id, amount }` until it is settled, and the id stops a retry from paying twice. New kinds of step need a case in `firestore.rules`.
- **Call `gamePlayed()` when a game ends**, in every game. That is what pays the daily bonus.
- **Blackjack saves the hand before it takes the bet**, so a reload resumes the same cards.
- **Poker chips follow the seat.** Each person's browser keeps its held amount level with its stack, and settles it on leaving, going bust or the table closing. Closing waits for the hand to finish.
- **`view()` is the only way state leaves the host.** A new secret must be hidden there, and a new field must be added to `checkView()`. Seats change hands mid-game, so `gone` players' cards belong to nobody.
- **Poker’s animations and sounds come from comparing views**, in `changes()`, as a guest receives nothing else. The page is always drawn in its final state first, so skipping an animation loses nothing.
- Card numbers are positions (`suit * 13 + rank`), and `RANKS` and `SUITS` must keep their order: saved hands and tables use them.

## Things to keep true: who's online

- **Hidden people are in `unseen`, not `online`**, and only admins can read it. Never copy them anywhere others can read, and keep telling people that an admin still sees them.
- **Admins are documents in `admins`**, named after the user id and made by hand in the Firebase console. This repo is public, so never put an admin's id or email in it.
- Admins see every account. That reads two documents per account, so `accounts()` runs when the list is opened, never on the 30 s refresh.
- Nothing is sent until the account says whether the person hides. A refused update means they hid on another device.
- Pages check for invitations every 30 s and report in every 2 min, to stay within Firebase's free daily limits. Work out the reads before making either faster.
- Every page calls `initPeople()`. Its `table()` gives the room others can be invited to. Its `panel` shows a short list that stays on screen, as in Tideline's home screen on large windows: 5 people every 2 minutes at most (150 reads an hour), only while it can be seen, and never the hidden ones.

## Things to keep true: Tideline and accounts

- **Card text comes from the power spec** through `powerText()`. Never write card text by hand. A new power op needs a case in `powerText()`, an entry in `EFFECT_OF`, in `power()` in the engine, and in `WORTH` in the bot.
- **Card ids are array positions** in `data.js`. Add cards at the end: reordering breaks saved games and the tutorial's fixed hands. A card's last column is the fewest players it is used with; `deckFor()` picks the deck, so do not assume every card is in play.
- **Game state is plain JSON**, including the random number state. Saving, resuming, online sync and the hard bot all copy it. Use the engine's `rand(S)` for rules, not `Math.random()`.
- **The host's browser runs online games.** Guests only receive states. Any new secret must be removed in `hideFrom()`, and any new state field a guest needs must be added to `checkState()`, or it is dropped.
- **The home screen is the lobby.** Inviting a friend opens the room at once, and guests see the table (`checkTable()`) before they sit. Empty seats close up when the game starts, so `net.begin()` renumbers them. Leaving a new table frees the seat; a reload or a saved game keeps it.
- **Do not trust network data.** Check guest moves with `legal()`, check host messages in `online.js`, and pass names and messages through `esc()` before putting them in HTML.
- **Animations compare the table before and after a redraw**, finding elements by `data-at`. Keep those attributes when changing markup, and respect reduced motion.
- **Sounds also come from comparing states**, in `heard()`, so guests hear them too. They play with reduced motion on, without the waits. Its waits must match the flights in `motion.js`.
- **The whole shore must stay clear of the card tray** in windows of 1280 by 585 and up. Windows under 900px high get a tighter layout in `style.css`, and its media query must match the one in `fit.js`. The game is zoomed by `--fit`: inside it, divide window units and measured positions by that.
- **Past games must keep opening.** Records hold a `checkState()` table plus the scores it ended with. If a change makes old tables fail that check, bump `v` in `record.js` and keep reading the old form.
- **`firestore.rules` is the only thing protecting accounts.** The Firebase config is public. Test rule changes with the Firebase emulator, and publish them before pushing code that needs them: a push does not update them.
- **Only playing with other people, and Quantabucks, need an account.** Opening or joining a table starts with `signedInFirst()`, which opens the sign-in card if nobody is signed in; any new way into an online game must too. An invite link opens the card at once. Signing out at a Tideline table that hasn’t started leaves it, but a game in progress is never interrupted. This is a browser check only: hosts do not verify who joins. Someone already signed in can still play if Firebase is unreachable. Signed out, Tideline games are kept in the device list until the person adds them to an account, and blackjack hands (`S.free`) have no bet and never touch the wallet or storage.
- Hard must not use hidden cards: `imagine()` deals them out afresh.
- When rules change, update `rules.js` and `tutorial.js` too.

## Adding another game

- Give it its own folder, `games/<name>/`, with its own data, engine, UI and tests, and a box in the cupboard: an entry in `GAMES` in `js/home.js` and its colours and lettering in `css/games.css`.
- Old Tideline invite links look like `/?join=CODE`. The root page sends them on to `games/tideline/`.
- Every game has the same header, `<header class="topbar">` (styled in `css/site.css`): back, name, balance, then a menu with its tutorial, rules card, past games if it keeps them, who’s online and account. Back is a `.btn.small.back` and goes one step: “All games” (`../../`) normally, or out of the table or game while in one. Disable menu items that can’t be used during a game rather than hiding them.
- Give each game its own `localStorage` keys and online room prefix. Tideline uses `slack-water-save`, `slack-water-seat-*`, `slack-water-muted` and `slack-water-`. Those date from its old name, Slack Water; keep them, because renaming them loses saved games. Poker uses `rack-poker-`, blackjack `blackjack-`.
- Past games: call `gameHistory('<name>')`, write that game's own version of `record.js`, and add the name to `HISTORIES` in `account.js`, or deleting an account leaves its games behind. The stored fields a list needs (`game`, `at`, `players`, `you`) are the same for every game. Poker and blackjack keep no past games.
- Share code only once two games need it.
- Each game needs a tutorial, a rules card and a headless simulation test, and `npm test` should run them all.

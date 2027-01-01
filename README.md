# Bored game

A page of browser games:

- **Tideline**, a board game about building a shoreline of creatures around a moving tide. Two to four players: you, plus friends online or computer players at three levels.
- **Rack Poker**, no-limit Texas hold'em online for two to six people, with a deck of server racks.
- **Blackjack** against a dealer that always holds on 17.

Each person plays on their own device.

## Quantabucks

Poker and blackjack are played for Quantabucks, play money with no real value. Every account starts with 1,000,000 and gets 100,000 more after the first finished game of each day, in any game. Days change at midnight UTC.

The site has no server, so each player's browser reports its own results. `firestore.rules` blocks the obvious cheats, such as a second bonus or betting more than you have, but not everything.

## Run it

    npm start        # then open http://localhost:8080
    npm test         # rules, wallet, syncing and difficulty checks

There is no build step and nothing to install.

## Put it on GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository, open Settings, then Pages.
3. Choose "Deploy from a branch", pick `main` and `/ (root)`, and save.

## Who's online

Signed-in players can see who is on the site or was in the last week, and invite them to a table. Anyone can hide from the list. Admins still see them, and see every account, most recently active first.

To make someone an admin, open the Firebase console. Copy their User UID from Authentication, then in Firestore create a collection `admins` with a document whose ID is that UID. The document can be empty.

## Online play

The host's browser runs the game and friends connect to it directly over WebRTC. The free public PeerJS service introduces the browsers. To use your own server, edit `js/config.js`. The host must keep the page open; if it reloads, "Resume saved game" in Tideline and "Go back to it" in Rack Poker reopen the same room. A guest who reloads rejoins their seat automatically.

The host's browser holds every hand, so a determined host could look. Play with people you trust.

## Past games

Finished Tideline games, with their final shores and scores, are kept in the player's account. "Past games" on the home screen opens or deletes the latest 300.

## Accounts

Tideline against the computer, blackjack without bets and the practice games work without an account. Playing with other people or for Quantabucks needs a free one. People sign in with an email and password, and other players see their username. Quantabucks and finished games are kept in the account and appear wherever that person signs in. Accounts use Firebase Authentication and Firestore, set in `js/config.js`.

To use your own Firebase project: turn on Email/Password sign-in, create a Firestore database, add your site to the authorized domains, and publish `firestore.rules` in the console. Publish the rules again whenever that file changes.

## Third-party code

`vendor/firebase/` is the Firebase JS SDK 13.5.1, Apache 2.0 licensed (`vendor/firebase.LICENSE`).

`vendor/peerjs.min.js` is PeerJS 1.5.5, MIT licensed (`vendor/peerjs.LICENSE`).

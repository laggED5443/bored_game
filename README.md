# Tideline

A browser game about building a shoreline of creatures around a moving tide. Two to four players: you, plus friends online or computer players. Each person plays on their own device. The computer plays at three levels.

## Run it

    npm start        # then open http://localhost:8080
    npm test         # rules checks and difficulty checks

There is no build step and nothing to install.

## Put it on GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository, open Settings, then Pages.
3. Choose "Deploy from a branch", pick `main` and `/ (root)`, and save.

## Online play

The host's browser runs the game and friends connect to it directly over WebRTC. The free public PeerJS service introduces the browsers. To use your own server, edit `js/config.js`. The host must keep the page open; if it reloads, "Resume saved game" reopens the same room. A guest who reloads rejoins their seat automatically.

The host's browser holds every hand, so a determined host could look. Play with people you trust.

## Past games

Finished games, with their final shores and scores, are kept in the browser that played them, up to the latest 300. "Past games" on the home screen opens or deletes them. They do not move between devices, and clearing browser data removes them.

## Third-party code

`vendor/peerjs.min.js` is PeerJS 1.5.5, MIT licensed (`vendor/peerjs.LICENSE`).

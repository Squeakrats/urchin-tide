# Urchin Tide

A falling-pair puzzle game for phones and laptops. Steer pairs of shells into a
rock pool and line up four of one colour, across or down, to wash out the critters.
Loose shells fall and can set off chains, which multiply the score.

## Controls

| | Touch | Keyboard |
|---|---|---|
| Move | drag sideways, or buttons | ← → |
| Lower | drag down, or hold button | ↓ |
| Drop | flick down | Space |
| Rotate | tap left or right half, or buttons | Z / X or ↑ |
| Pause | pause button | P or Esc |
| Mute | in the menu | M |

## High scores

The top 10 runs are kept in the browser's localStorage, so they belong to one
device and browser. A run starts at Play and carries on through "Next level"
until the pool fills or the last level is cleared. Its score is saved after every
level, so closing the tab doesn't lose a cleared level.

## Develop

    npm install
    npm run dev     # also reachable from a phone on the same Wi-Fi
    npm test
    npm run build   # outputs dist/

## Deploy to GitHub Pages

1. Push this folder to a GitHub repository on the `main` branch.
2. In the repository, open Settings > Pages and set Source to "GitHub Actions".
3. Push again, or run the "Deploy to GitHub Pages" workflow by hand.

Asset paths are relative, so any repository name works.

## Offline play

The game is a PWA. After one visit it works offline and can be installed
("Add to Home Screen" on phones, the install icon in desktop Chrome). The build
writes `dist/sw.js`, a service worker that caches every file in `dist/`.
When the player is online the page always comes from the network, so each
deploy reaches them on their next load. When they are offline the cached copy
is used. The worker's logic is in `src/sw.js`, and the step that writes it is in
`vite.config.ts`. It only runs in production builds, not under `npm run dev`.

## Layout

- `src/engine.ts`: rules, with no browser dependencies
- `src/render.ts`: canvas drawing
- `src/input.ts`: keyboard, buttons and gestures
- `src/audio.ts`: synthesised effects and music
- `src/scores.ts`: the high score table, with no browser dependencies
- `src/main.ts`: screens, saved settings and the frame loop

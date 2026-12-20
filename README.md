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

## Layout

- `src/engine.ts`: rules, with no browser dependencies
- `src/render.ts`: canvas drawing
- `src/input.ts`: keyboard, buttons and gestures
- `src/audio.ts`: synthesised effects and music
- `src/main.ts`: screens, saved settings and the frame loop

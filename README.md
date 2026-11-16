# Ball Battle Royale

A spectator-style battle royale where 16 AI-driven balls, each with its own personality, fight on a shrinking ring arena. Built with TypeScript, Babylon.js and cannon-es.

https://github.com/idiovoidi/Ball-Battle-Royale/raw/main/docs/gameplay.mp4

> If the video doesn't play inline, open [docs/gameplay.mp4](docs/gameplay.mp4).

## Screenshots

![Battle](docs/screenshot-battle.png)
![Overview camera](docs/screenshot-overview.png)
![Following a ball](docs/screenshot-follow.png)

## Features

- Last ball standing wins; the outer ring falls away over time, so balls get ring-outs
- Per-ball personality traits (aggression, caution, cunning, greed, ...) that drive AI behaviour
- Live standings, kill feed, and a stat panel for any ball you click
- Director, overview and follow cameras; adjustable speed, ball count, seeds and replays
- Procedural audio and visual effects

## Getting started

```bash
npm install
npm run dev      # start the dev server
npm run build    # production build
npm run test:run # run tests
npm run lint
```

## Controls

| Input | Action |
| --- | --- |
| Drag / wheel | Orbit / zoom |
| Click a ball | Follow it (Esc to stop) |
| Space | Pause |
| 1 / 2 / 3 | 1x / 2x / 4x speed |
| C | Cycle camera |
| N | New match |
| R | Replay |
| M | Mute |
| H | Hide UI |

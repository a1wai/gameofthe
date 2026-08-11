# Marquee Arcade

A 3D retro wood-paneled arcade hall — built with **Three.js**, **GSAP**
and WebGL Canvas — hosting 50 classic arcade/casual game concepts, 20 of
them fully playable. 100% static: no bundler, no Node server at runtime,
deployable straight to GitHub Pages.

Float through a warm, brass-trimmed amphitheater of floating game
cabinets lit by swaying pendant lamps, filter them by category or
search, click one to swoop the camera into its screen, and play — all
inside a glassmorphism-framed modal with live score, pause menu and a
controls guide.

Every implemented game carries its **own distinct art direction** rather
than a single house style — a monochrome LCD handheld, a green phosphor
vector CRT, an ink-wash brush painting, a steampunk sky, a chalkboard
classroom, and more. See [Game roster](#game-roster) below.

## Tech stack

- **Three.js** (r160, loaded as a native ES module via CDN import map) — the
  3D hub scene *and* every mini-game render through it (each game owns its
  own `WebGLRenderer`/`Scene`/camera via the shared engine).
- **GSAP** — camera fly-in/fly-out tweens.
- **Vanilla CSS** — warm glassmorphism overlays. No CSS framework/build
  step required.

No `npm install`, no bundler, no backend. Open `index.html` through any
static file server and it runs.

## Directory structure

```
.
├── index.html                  # entry point — import map + DOM shell
├── style.css                   # global glassmorphism / warm-arcade theme
├── .github/workflows/deploy.yml
└── src/
    ├── main.js                 # bootstraps HubScene + UI + GameRegistry
    ├── core/
    │   └── BaseGame.js         # shared Three.js game engine: loop, input, score, lifecycle
    ├── hub/
    │   ├── HubScene.js         # Three.js scene, camera, lights, raycasting, GSAP zoom
    │   └── Cabinet.js          # one floating wood-and-brass game cabinet
    ├── ui/
    │   ├── FilterBar.js        # glass search + category pill bar
    │   ├── GameModal.js        # play modal: canvas, HUD, pause menu, controls guide
    │   └── Toast.js            # lightweight toast notifications
    └── games/
        ├── GameRegistry.js         # metadata for all 50 games
        └── ...Game.js               # 20 implemented games, one file each (see below)
```

## Running locally

Because the app uses native ES modules (`import`/`export`), it must be
served over `http://`, not opened directly as a `file://` URL. Any static
file server works, for example:

```bash
npx serve .
# or
python3 -m http.server 8080
```

Then open the printed local URL in a modern browser (Chrome, Firefox,
Edge, or Safari — anything with WebGL2 + ES module support).

## Game roster

20 of the 50 registry entries are fully implemented, four per category,
each with its own theme:

| # | Game | Category | Theme |
|---|------|----------|-------|
| 1 | Pocket Snake | Grid & Maze | Monochrome LCD handheld |
| 2 | Torchlit Labyrinth | Grid & Maze | Haunted stone dungeon, roaming spirits |
| 3 | Sokoban Shift | Grid & Maze | Wooden crate warehouse |
| 4 | Circuit Cycle | Grid & Maze | Copper-trace circuit board |
| 11 | Vector Asteroids | Space & Shooters | Green phosphor vector CRT |
| 12 | Amber Invaders | Space & Shooters | Amber monochrome arcade terminal |
| 13 | Galactic Defender | Space & Shooters | Deep-space nebula |
| 14 | Void Runner | Space & Shooters | Real perspective wireframe tunnel |
| 21 | Crystal Cavern Breaker | Physics & Aiming | Gemstone cave |
| 22 | Retro Pinball | Physics & Aiming | Wood-and-brass pinball table |
| 23 | Trajectory Golf | Physics & Aiming | Bright mini-golf course |
| 24 | Cannon Siege | Physics & Aiming | Dusk medieval castle siege |
| 31 | Skyline Runner | Platformers | Warm sunset city skyline |
| 32 | Ninja Dash | Platformers | Ink-wash brush painting |
| 33 | Gravity Flip Labyrinth | Platformers | Bioluminescent crystal cave |
| 34 | Jetpack Ascent | Platformers | Steampunk brass-and-copper sky |
| 41 | Memory Match Arcade | Casual Logic | Vintage playing cards on felt |
| 42 | Word Grid Search | Casual Logic | Weathered parchment & ink |
| 43 | Number Merge 2048 | Casual Logic | Pastel paper-craft tiles |
| 44 | Chalkboard Math Blitz | Casual Logic | Green chalkboard classroom |

The remaining 30 entries are reserved slots — see below to fill one in.

## Adding a new game

The `GameRegistry` is the single source of truth the hub, filter bar and
modal all read from — the 30 remaining entries already have
title/category/description/controls defined and are just waiting for a
`gameClass`. Each game is free to invent its own visual theme; there's no
single house style to match.

1. Create `src/games/YourGame.js`:

   ```js
   import * as THREE from 'three';
   import { BaseGame } from '../core/BaseGame.js';

   export class YourGame extends BaseGame {
     init() {
       this.useOrthoWorld(); // top-down 2D-style world, Y-up, 1 unit ≈ 1 px
       // set up this.scene meshes/lights here
     }
     update(dt) { /* advance simulation */ }
     // render() defaults to renderer.render(scene, camera) — override only
     // if you need an EffectComposer or a second pass.
   }
   ```

2. In `src/games/GameRegistry.js`, import it and set it on the matching
   entry:

   ```js
   import { YourGame } from './YourGame.js';
   // ...
   { id: 15, title: 'Comet Storm', category: 'space-shooters', gameClass: YourGame, /* ... */ }
   ```

That's it — the cabinet automatically becomes clickable, the modal wires
up score/lives/pause/restart for free, and the "COMING SOON" badge
disappears.

**Watch out for `this.options`** — `BaseGame`'s constructor stores the
`{onScoreChange, onLivesChange, onGameOver}` callbacks on `this.options`.
Don't reuse that property name for your own game state (an early draft of
one game did exactly this and silently broke its own score/lives HUD).

## Deployment (GitHub Pages)

`.github/workflows/deploy.yml` builds nothing — it just uploads the repo
as a Pages artifact and deploys it on every push to `main`. To enable it:

1. Repo **Settings → Pages → Build and deployment → Source**: choose
   **GitHub Actions**.
2. Push to `main` (or run the workflow manually from the **Actions** tab).
3. The hub will be live at `https://<your-username>.github.io/<repo>/`.

All asset paths in `index.html`/`main.js` are relative, so this works
whether the site is served from a custom domain, `username.github.io`, or
a `username.github.io/repo-name/` project path.

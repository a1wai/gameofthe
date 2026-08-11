# Neon Arcade Hub

A 3D synthwave arcade hub — built with **Three.js**, **GSAP** and plain
**HTML5 Canvas** — hosting 50 classic arcade/casual game concepts. 100%
static: no bundler, no Node server at runtime, deployable straight to
GitHub Pages.

Float through a neon amphitheater of holographic game cabinets, filter
them by category or search, click one to swoop the camera into its
screen, and play — all inside a glassmorphism-framed modal with a
retro CRT overlay, live score, pause menu and controls guide.

## Tech stack

- **Three.js** (r160, loaded as a native ES module via CDN import map) — 3D
  hub scene, cabinets, lighting, particles, `EffectComposer` bloom.
- **GSAP** — camera fly-in/fly-out tweens.
- **Vanilla HTML5 Canvas (ES modules)** — each mini-game is a self-contained
  class extending a shared `BaseGame` engine.
- **Vanilla CSS** — dark cyberpunk theme, glassmorphism overlays, CRT scanline
  effects. No CSS framework/build step required.

No `npm install`, no bundler, no backend. Open `index.html` through any
static file server and it runs.

## Directory structure

```
.
├── index.html                  # entry point — import map + DOM shell
├── style.css                   # global glassmorphism / cyberpunk theme
├── .github/workflows/deploy.yml
└── src/
    ├── main.js                 # bootstraps HubScene + UI + GameRegistry
    ├── core/
    │   └── BaseGame.js         # shared game engine: loop, input, score, lifecycle
    ├── hub/
    │   ├── HubScene.js         # Three.js scene, camera, lights, raycasting, GSAP zoom
    │   └── Cabinet.js          # one floating holographic game card
    ├── ui/
    │   ├── FilterBar.js        # glass search + category pill bar
    │   ├── GameModal.js        # play modal: canvas, CRT frame, HUD, pause menu
    │   └── Toast.js            # lightweight toast notifications
    └── games/
        ├── GameRegistry.js         # metadata for all 50 games
        ├── EndlessSnakeGame.js     # Game 01 — Grid & Maze
        ├── VectorAsteroidsGame.js  # Game 11 — Space & Shooters
        └── BrickBreakerGame.js     # Game 21 — Physics & Aiming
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

## Adding a new game

The `GameRegistry` is the single source of truth the hub, filter bar and
modal all read from — 47 of the 50 entries are already defined with
title/category/description/controls and are just waiting for a
`gameClass`.

1. Create `src/games/YourGame.js`:

   ```js
   import { BaseGame } from '../core/BaseGame.js';

   export class YourGame extends BaseGame {
     init() { /* set up entities/state */ }
     update(dt) { /* advance simulation */ }
     render() { /* draw to this.ctx */ }
   }
   ```

2. In `src/games/GameRegistry.js`, import it and set it on the matching
   entry:

   ```js
   import { YourGame } from './YourGame.js';
   // ...
   { id: 12, title: 'Wave Invaders', category: 'space-shooters', gameClass: YourGame, /* ... */ }
   ```

That's it — the cabinet automatically becomes clickable, the modal wires
up score/lives/pause/restart for free, and the "COMING SOON" badge
disappears.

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

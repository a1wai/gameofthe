/**
 * main.js — application bootstrap.
 * Wires the 3D HubScene, the glassmorphism UI (filter bar, game modal,
 * toasts) and the GameRegistry together. This is the only file that
 * knows about all of them at once; everything else stays decoupled and
 * talks through the small event/callback surface each module exposes.
 */
import { HubScene } from './hub/HubScene.js';
import { FilterBar } from './ui/FilterBar.js';
import { GameModal } from './ui/GameModal.js';
import { showToast } from './ui/Toast.js';
import { GAME_REGISTRY, getImplementedCount } from './games/GameRegistry.js';

const TOTAL_GAMES = GAME_REGISTRY.length;

function setLoadingProgress(pct, hint) {
  const fill = document.getElementById('loading-bar-fill');
  if (fill) fill.style.width = `${Math.min(100, pct)}%`;
  const hintEl = document.querySelector('.loading-hint');
  if (hintEl && hint) hintEl.textContent = hint;
}

function hideLoadingScreen() {
  document.getElementById('loading-screen')?.classList.add('is-hidden');
}

function showWebglError() {
  const screen = document.getElementById('loading-screen');
  if (!screen) return;
  screen.querySelector('.loading-bar')?.remove();
  const hint = screen.querySelector('.loading-hint');
  if (hint) {
    hint.textContent = 'WebGL is unavailable in this browser — the 3D arcade hub needs it to run. Try a recent version of Chrome, Firefox, Edge or Safari.';
    hint.style.maxWidth = '46ch';
    hint.style.textAlign = 'center';
    hint.style.color = '#d9503c';
  }
}

function hasWebgl() {
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
  } catch {
    return false;
  }
}

async function bootstrap() {
  if (!hasWebgl()) {
    showWebglError();
    return;
  }

  setLoadingProgress(20, 'loading typefaces…');
  await Promise.race([
    document.fonts?.ready ?? Promise.resolve(),
    new Promise((resolve) => setTimeout(resolve, 1200)), // never block the hub for long on a slow font CDN
  ]);

  setLoadingProgress(55, 'building the arcade…');
  const canvas = document.getElementById('hub-canvas');
  const hub = new HubScene(canvas);

  const modal = new GameModal(document.getElementById('modal-root'));

  hub.on('cabinet:enter', (gameData) => {
    modal.open(gameData, { onClose: () => hub.returnToHub() });
  });

  hub.on('cabinet:comingsoon', (gameData) => {
    showToast(`${gameData.title} is coming soon!`, 'warn');
  });

  const hudCount = document.getElementById('hud-count');
  hub.on('filter:count', (visible) => {
    if (hudCount) hudCount.textContent = `${visible} / ${TOTAL_GAMES} cabinets`;
  });

  const filterBar = new FilterBar(document.getElementById('filter-bar'), {
    onChange: (state) => hub.setFilter(state),
  });

  setLoadingProgress(85, `${getImplementedCount()} playable cabinets online…`);

  hub.on('ready', () => {
    setLoadingProgress(100, 'welcome to the arcade');
    filterBar.show();
    document.getElementById('hud-hint').hidden = false;
    setTimeout(hideLoadingScreen, 250);
  });

  hub.start();
}

bootstrap().catch((err) => {
  console.error('[MarqueeArcade] failed to start:', err);
  showWebglError();
});

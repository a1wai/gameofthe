/**
 * GameModal — the overlay that hosts a running mini-game: retro CRT-framed
 * canvas, live score/lives HUD, pause menu, game-over screen and a
 * controls-guide footer. Owns the BaseGame instance's lifecycle while open.
 */
export class GameModal {
  /** @param {HTMLElement} rootEl mount point (e.g. #modal-root) */
  constructor(rootEl) {
    this.root = rootEl;
    this.game = null;
    this.gameData = null;
    this.onClose = null;

    this._build();
  }

  // =====================================================================
  // DOM
  // =====================================================================

  _build() {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'modal-backdrop';

    this.backdrop.innerHTML = `
      <div class="modal-frame" role="dialog" aria-modal="true">
        <div class="modal-titlebar">
          <div class="modal-title-group">
            <span class="modal-title" id="modal-title"></span>
            <span class="modal-category" id="modal-category"></span>
          </div>
          <div class="modal-hud">
            <span class="modal-lives" id="modal-lives"></span>
            <span class="modal-score" id="modal-score">0</span>
            <button type="button" class="modal-btn" id="modal-pause" title="Pause / Resume" aria-label="Pause">⏸</button>
            <button type="button" class="modal-btn is-close" id="modal-close" title="Close" aria-label="Close">✕</button>
          </div>
        </div>
        <div class="modal-stage">
          <canvas id="modal-canvas"></canvas>
          <div class="crt-overlay"></div>
          <div class="crt-flicker"></div>
          <div class="modal-overlay-panel" id="modal-overlay" hidden></div>
        </div>
        <div class="modal-footer">
          <div class="controls-guide" id="modal-controls"></div>
          <div class="controls-guide"><kbd>Esc</kbd> quit to hub</div>
        </div>
      </div>
    `;

    this.root.appendChild(this.backdrop);

    this.$title = this.backdrop.querySelector('#modal-title');
    this.$category = this.backdrop.querySelector('#modal-category');
    this.$score = this.backdrop.querySelector('#modal-score');
    this.$lives = this.backdrop.querySelector('#modal-lives');
    this.$pauseBtn = this.backdrop.querySelector('#modal-pause');
    this.$closeBtn = this.backdrop.querySelector('#modal-close');
    this.$canvas = this.backdrop.querySelector('#modal-canvas');
    this.$stage = this.backdrop.querySelector('.modal-stage');
    this.$overlay = this.backdrop.querySelector('#modal-overlay');
    this.$controls = this.backdrop.querySelector('#modal-controls');
    this.$crtOverlay = this.backdrop.querySelector('.crt-overlay');
    this.$crtFlicker = this.backdrop.querySelector('.crt-flicker');

    this.$pauseBtn.addEventListener('click', () => this._togglePause());
    this.$closeBtn.addEventListener('click', () => this.close());
    this.backdrop.addEventListener('pointerdown', (e) => {
      if (e.target === this.backdrop) this.close();
    });

    this._onKeyDown = (e) => {
      if (e.code === 'Escape') this.close();
      if (e.code === 'KeyP') this._togglePause();
    };

    this._resizeObserver = new ResizeObserver(() => this._resizeCanvas());
  }

  // =====================================================================
  // Public API
  // =====================================================================

  /**
   * @param {import('../games/GameRegistry.js').GAME_REGISTRY[number]} gameData
   * @param {{ onClose?: () => void }} [options]
   */
  open(gameData, { onClose } = {}) {
    if (!gameData.gameClass) return; // safety net — caller should already guard this

    this.gameData = gameData;
    this.onClose = onClose || null;

    this.$title.textContent = gameData.title;
    this.$category.textContent = gameData.category.replace('-', ' ');
    this.$controls.textContent = gameData.controls;
    this.$score.textContent = '0';
    this.$lives.textContent = '';
    this._hideOverlay();

    this.root.style.display = '';
    // force reflow so the CSS transition actually plays
    void this.backdrop.offsetWidth;
    this.backdrop.classList.add('is-open');

    this._hasSized = false;
    this._resizeObserver.observe(this.$stage);
    window.addEventListener('keydown', this._onKeyDown);

    const GameClass = gameData.gameClass;
    // Only CRT-tube-themed games (LCD handhelds, vector scopes, phosphor
    // monitors) want scanlines baked over them — most of the roster now has
    // its own distinct in-scene art direction that a global CRT tint would clash with.
    const wantsCrt = !!GameClass.crtEffect;
    this.$crtOverlay.hidden = !wantsCrt;
    this.$crtFlicker.hidden = !wantsCrt;

    this.game = new GameClass(this.$canvas, {
      onScoreChange: (score) => { this.$score.textContent = String(score); },
      onLivesChange: (lives) => this._updateLives(lives),
      onGameOver: (finalScore) => this._showGameOver(finalScore),
    });
    this._resizeCanvas();
    this.game.start();
    this._updateLives(this.game.lives);
    this.$pauseBtn.textContent = '⏸';
  }

  _updateLives(lives) {
    this.$lives.textContent = lives > 0 ? '❤'.repeat(lives) : '';
  }

  close() {
    if (!this.gameData) return;

    this.backdrop.classList.remove('is-open');
    this._resizeObserver.unobserve(this.$stage);
    window.removeEventListener('keydown', this._onKeyDown);

    this.game?.destroy();
    this.game = null;
    this.gameData = null;

    const cb = this.onClose;
    this.onClose = null;
    setTimeout(() => { this.root.style.display = 'none'; }, 260); // matches CSS transition

    if (cb) cb();
  }

  // =====================================================================
  // Internal
  // =====================================================================

  _resizeCanvas() {
    if (!this.game) return;
    const rect = this.$stage.getBoundingClientRect();
    this.$canvas.style.width = `${rect.width}px`;
    this.$canvas.style.height = `${rect.height}px`;

    // Only re-derive the game's internal logical resolution on the FIRST
    // layout. Games cache derived layout constants (grid cell size, brick
    // grid, etc.) in init() from that resolution — resizing it mid-run
    // would desync those constants from live entity positions. Later
    // viewport changes just rescale the canvas box via CSS instead
    // (the classic "fixed internal resolution, responsive display" pattern).
    if (!this._hasSized) {
      this.game.resize(rect.width, rect.height);
      this._hasSized = true;
    }
  }

  _togglePause() {
    if (!this.game || this.game.isGameOver) return;
    if (this.game.isPaused) {
      this.game.resume();
      this.$pauseBtn.textContent = '⏸';
      this._hideOverlay();
    } else {
      this.game.pause();
      this.$pauseBtn.textContent = '▶';
      this._showPauseMenu();
    }
  }

  _showPauseMenu() {
    this.$overlay.innerHTML = `
      <div class="overlay-title">PAUSED</div>
      <div class="overlay-btn-row">
        <button type="button" class="overlay-btn is-primary" data-action="resume">Resume</button>
        <button type="button" class="overlay-btn" data-action="restart">Restart</button>
        <button type="button" class="overlay-btn" data-action="quit">Quit to Hub</button>
      </div>
    `;
    this._wireOverlayActions();
    this.$overlay.hidden = false;
  }

  _showGameOver(finalScore) {
    this.$overlay.innerHTML = `
      <div class="overlay-title">GAME OVER</div>
      <div class="overlay-sub">final score: ${finalScore}</div>
      <div class="overlay-btn-row">
        <button type="button" class="overlay-btn is-primary" data-action="restart">Play Again</button>
        <button type="button" class="overlay-btn" data-action="quit">Quit to Hub</button>
      </div>
    `;
    this._wireOverlayActions();
    this.$overlay.hidden = false;
    this.$pauseBtn.textContent = '⏸';
  }

  _wireOverlayActions() {
    this.$overlay.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (action === 'resume') this._togglePause();
        else if (action === 'restart') { this.game.restart(); this._hideOverlay(); }
        else if (action === 'quit') this.close();
      });
    });
  }

  _hideOverlay() {
    this.$overlay.hidden = true;
    this.$overlay.innerHTML = '';
  }
}

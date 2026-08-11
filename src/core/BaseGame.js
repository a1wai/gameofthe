/**
 * BaseGame — shared arcade mini-game engine.
 *
 * Every game in /src/games extends this class and overrides the lifecycle
 * hooks (`init`, `update`, `render`, `destroy`) plus optionally
 * `onKeyDown` / `onKeyUp` / `onPointerDown` / `onPointerMove` / `onPointerUp`.
 *
 * BaseGame owns:
 *  - the canvas + 2D context
 *  - the fixed-ish requestAnimationFrame game loop (with clamped delta time)
 *  - keyboard / mouse / touch input normalization
 *  - score & lives tracking, with change callbacks the UI (GameModal) hooks into
 *  - pause / resume / destroy plumbing
 */
export class BaseGame {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Object} [options]
   * @param {(score:number)=>void} [options.onScoreChange]
   * @param {(lives:number)=>void} [options.onLivesChange]
   * @param {(finalScore:number)=>void} [options.onGameOver]
   * @param {number} [options.width]  logical width in px (default: canvas element size)
   * @param {number} [options.height] logical height in px
   */
  constructor(canvas, options = {}) {
    if (!canvas) throw new Error('BaseGame requires a canvas element');

    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.options = options;

    this.width = options.width || canvas.clientWidth || 640;
    this.height = options.height || canvas.clientHeight || 480;

    // --- state -------------------------------------------------------
    this.score = 0;
    this.lives = options.lives ?? 3;
    this.isRunning = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.elapsed = 0;

    // --- input state ---------------------------------------------------
    this.keys = new Set();               // currently held key codes
    this.pointer = { x: 0, y: 0, down: false };

    // --- internal loop bookkeeping --------------------------------------
    this._rafId = null;
    this._lastTime = 0;
    this._boundLoop = this._loop.bind(this);

    this._bindInput();
    this._applyCanvasResolution();
  }

  // =====================================================================
  // Lifecycle hooks — override in subclasses
  // =====================================================================

  /** Called once before the loop starts. Set up entities/state here. */
  init() {}

  /** Called every frame with delta time in seconds (clamped). */
  update(_dt) {}

  /** Called every frame after update(); draw to this.ctx here. */
  render() {}

  /** Called when the game is torn down (modal closed). Clean up timers etc. */
  destroy() {
    this._unbindInput();
    this._stopLoop();
  }

  // Optional input hooks a subclass can override -----------------------
  onKeyDown(_code) {}
  onKeyUp(_code) {}
  onPointerDown(_pos) {}
  onPointerMove(_pos) {}
  onPointerUp(_pos) {}

  // =====================================================================
  // Public control surface (used by GameModal)
  // =====================================================================

  /** Boots init() and starts the render loop. */
  start() {
    if (this.isRunning) return;
    this.init();
    this.isRunning = true;
    this.isPaused = false;
    this._lastTime = performance.now();
    this._rafId = requestAnimationFrame(this._boundLoop);
  }

  pause() {
    if (!this.isRunning || this.isPaused) return;
    this.isPaused = true;
    this._stopLoop();
  }

  resume() {
    if (!this.isRunning || !this.isPaused || this.isGameOver) return;
    this.isPaused = false;
    this._lastTime = performance.now();
    this._rafId = requestAnimationFrame(this._boundLoop);
  }

  /** Resets score/lives/state and calls init() again without re-binding input. */
  restart() {
    this._stopLoop();
    this.score = 0;
    this.lives = this.options.lives ?? 3;
    this.isGameOver = false;
    this.isPaused = false;
    // init() runs after these resets, and subclasses are free to adjust
    // score/lives further inside it (e.g. a lives-less game zeroing lives
    // out) — emit afterwards so the HUD reflects whatever init() settled on.
    this.init();
    this._emitScore();
    this._emitLives();
    this.isRunning = true;
    this._lastTime = performance.now();
    this._rafId = requestAnimationFrame(this._boundLoop);
  }

  /** Resizes the backing canvas resolution to match new CSS dimensions. */
  resize(width, height) {
    this.width = width;
    this.height = height;
    this._applyCanvasResolution();
  }

  // =====================================================================
  // Score / lives helpers for subclasses
  // =====================================================================

  addScore(amount) {
    this.score += amount;
    this._emitScore();
  }

  setScore(value) {
    this.score = value;
    this._emitScore();
  }

  loseLife() {
    this.lives = Math.max(0, this.lives - 1);
    this._emitLives();
    if (this.lives <= 0) this.gameOver();
    return this.lives;
  }

  gameOver() {
    if (this.isGameOver) return;
    this.isGameOver = true;
    this._stopLoop();
    if (typeof this.options.onGameOver === 'function') {
      this.options.onGameOver(this.score);
    }
  }

  _emitScore() {
    if (typeof this.options.onScoreChange === 'function') this.options.onScoreChange(this.score);
  }

  _emitLives() {
    if (typeof this.options.onLivesChange === 'function') this.options.onLivesChange(this.lives);
  }

  // =====================================================================
  // Internal: loop
  // =====================================================================

  _loop(now) {
    if (!this.isRunning || this.isPaused) return;

    // Clamp dt to avoid a "spiral of death" after tab-throttling / long pauses.
    const dt = Math.min(0.05, (now - this._lastTime) / 1000);
    this._lastTime = now;
    this.elapsed += dt;

    this.update(dt);
    this.render();

    this._rafId = requestAnimationFrame(this._boundLoop);
  }

  _stopLoop() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  // =====================================================================
  // Internal: input normalization
  // =====================================================================

  _bindInput() {
    this._onKeyDown = (e) => {
      this.keys.add(e.code);
      this.onKeyDown(e.code);
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
      this.onKeyUp(e.code);
    };
    this._onPointerMove = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.width / rect.width;
      const scaleY = this.height / rect.height;
      this.pointer.x = (e.clientX - rect.left) * scaleX;
      this.pointer.y = (e.clientY - rect.top) * scaleY;
      this.onPointerMove({ ...this.pointer });
    };
    this._onPointerDown = (e) => {
      this.pointer.down = true;
      this._onPointerMove(e);
      this.onPointerDown({ ...this.pointer });
    };
    this._onPointerUp = (e) => {
      this.pointer.down = false;
      this.onPointerUp({ ...this.pointer });
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointerup', this._onPointerUp);
  }

  _unbindInput() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointerup', this._onPointerUp);
  }

  // =====================================================================
  // Internal: HiDPI-correct canvas backing store
  // =====================================================================

  _applyCanvasResolution() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Convenience: is a key currently held?
  isKeyDown(code) {
    return this.keys.has(code);
  }
}

import * as THREE from 'three';

/**
 * BaseGame — shared Three.js-powered arcade mini-game engine.
 *
 * Every game in /src/games extends this class. BaseGame owns the
 * WebGLRenderer + an empty Scene; each subclass builds its own camera,
 * lights and meshes in `init()` so it can carry its own distinct visual
 * theme, while lifecycle, input, scoring and the game loop stay uniform
 * across all games.
 *
 * Lifecycle hooks to override:
 *  - init()       set up scene/camera/entities (called once, on start/restart)
 *  - update(dt)   advance simulation (dt in seconds, clamped)
 *  - render()     draw the frame (default: renderer.render(scene, camera))
 *  - destroy()    called on modal close, after the loop/input are torn down
 *  - onResize(w,h) reconfigure the camera frustum for a new canvas size
 */
export class BaseGame {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Object} [options]
   * @param {(score:number)=>void} [options.onScoreChange]
   * @param {(lives:number)=>void} [options.onLivesChange]
   * @param {(finalScore:number)=>void} [options.onGameOver]
   * @param {number} [options.width]
   * @param {number} [options.height]
   * @param {number} [options.lives]
   */
  constructor(canvas, options = {}) {
    if (!canvas) throw new Error('BaseGame requires a canvas element');

    this.canvas = canvas;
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
    this.keys = new Set();
    this.pointer = { x: 0, y: 0, down: false };

    // --- internal loop bookkeeping --------------------------------------
    this._rafId = null;
    this._lastTime = 0;
    this._boundLoop = this._loop.bind(this);

    this._initRenderer();
    this._bindInput();
  }

  // =====================================================================
  // Three.js scaffolding — subclasses configure `this.camera` in init()
  // =====================================================================

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    // A sane default so a subclass that forgets to set one still renders something.
    this.camera = new THREE.PerspectiveCamera(50, this.width / this.height, 0.1, 1000);
    this.camera.position.set(0, 0, 10);
  }

  // =====================================================================
  // Lifecycle hooks — override in subclasses
  // =====================================================================

  init() {}
  update(_dt) {}
  render() { this.renderer.render(this.scene, this.camera); }

  /** Reconfigure the camera frustum for a new canvas size. Override for custom cameras. */
  onResize(width, height) {
    if (this.camera.isPerspectiveCamera) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    } else if (this.camera.isOrthographicCamera && this._usesOrthoWorld) {
      this.camera.right = width;
      this.camera.top = height;
      this.camera.updateProjectionMatrix();
    }
  }

  /**
   * Convenience for top-down 2D-style games: an orthographic camera whose
   * visible world exactly spans [0, this.width] x [0, this.height] in
   * Y-up world units (1 unit ≈ 1 CSS pixel), so gameplay math stays as
   * simple as plain Canvas2D coordinates while still rendering through
   * full 3D materials/lighting. Call once from init().
   */
  useOrthoWorld(depth = 100) {
    this._usesOrthoWorld = true;
    this.camera = new THREE.OrthographicCamera(0, this.width, this.height, 0, -depth, depth);
    this.camera.position.z = depth / 2;
    return this.camera;
  }

  destroy() {
    this._unbindInput();
    this._stopLoop();
    this._disposeScene();
    this.renderer.dispose();
  }

  onKeyDown(_code) {}
  onKeyUp(_code) {}
  onPointerDown(_pos) {}
  onPointerMove(_pos) {}
  onPointerUp(_pos) {}

  // =====================================================================
  // Public control surface (used by GameModal)
  // =====================================================================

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

  /** Tears down the current scene and calls init() again without re-binding input/renderer. */
  restart() {
    this._stopLoop();
    this._disposeScene();
    this.scene = new THREE.Scene();
    this.score = 0;
    this.lives = this.options.lives ?? 3;
    this.isGameOver = false;
    this.isPaused = false;
    this.elapsed = 0;
    // init() runs after these resets, and subclasses are free to adjust
    // score/lives further inside it — emit afterwards so the HUD reflects
    // whatever init() settled on.
    this.init();
    this._emitScore();
    this._emitLives();
    this.isRunning = true;
    this._lastTime = performance.now();
    this._rafId = requestAnimationFrame(this._boundLoop);
  }

  /** Resizes the renderer + lets the subclass reconfigure its camera frustum. */
  resize(width, height) {
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.onResize(width, height);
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

    // Clamp both ends: the upper bound guards against spiral-of-death after
    // a stall, the lower bound guards against a tiny negative delta from
    // rAF timestamp jitter (harmless on its own, but Math.floor(dt * k) on
    // a value like -1e-6 rounds to -1, not 0 — a real trap for any game
    // doing time-based integer scoring).
    const dt = Math.max(0, Math.min(0.05, (now - this._lastTime) / 1000));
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

  isKeyDown(code) {
    return this.keys.has(code);
  }

  // =====================================================================
  // Internal: GPU resource cleanup
  // =====================================================================

  /** Disposes every geometry/material/texture in the current scene graph to avoid leaking GPU memory between games. */
  _disposeScene() {
    if (!this.scene) return;
    this.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        materials.forEach((mat) => {
          Object.values(mat).forEach((value) => {
            if (value && value.isTexture) value.dispose();
          });
          mat.dispose();
        });
      }
    });
  }
}

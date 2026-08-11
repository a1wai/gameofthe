import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const COLS = 22;
const STEP_START_SEC = 0.14;
const STEP_MIN_SEC = 0.06;
const STEP_SPEEDUP_PER_FOOD = 0.004;

const LCD_PANEL = 0x9fc98a;   // pale backlit-LCD green
const LCD_OFF_DOT = 0x86b370; // faintly darker "ghost" segment, always visible
const LCD_ON_PIXEL = 0x16220f; // near-black active pixel (snake body / food)
const BEZEL = 0x2b2f24;       // dark plastic handheld casing

const DIRS = {
  ArrowUp: { x: 0, y: 1 }, KeyW: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 }, KeyS: { x: 0, y: -1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};

/**
 * Game 01 — Snake, reimagined as a monochrome LCD handheld (think early
 * '90s pocket games): pale backlit panel, faint always-on "ghost" dot
 * grid, dark plastic bezel, and blocky near-black pixels for the snake
 * and food. No glow, no particles — just a screen and a bezel.
 */
export class EndlessSnakeGame extends BaseGame {
  init() {
    this.useOrthoWorld();

    this.cell = this.width / COLS;
    this.cols = COLS;
    this.rows = Math.max(10, Math.floor(this.height / this.cell));

    // Grid coordinates stay a clean 0-based [0,cols)x[0,rows) space inside
    // this group; the group itself is offset to center that grid inside
    // the bezel (rows*cell rarely fills the canvas height exactly).
    this.screenRoot = new THREE.Group();
    this.screenRoot.position.y = (this.height - this.rows * this.cell) / 2;
    this.scene.add(this.screenRoot);

    this._buildBezelAndScreen();

    this.stepInterval = STEP_START_SEC;
    this.stepTimer = 0;

    const midX = Math.floor(this.cols / 2);
    const midY = Math.floor(this.rows / 2);
    this.snake = [
      { x: midX - 1, y: midY },
      { x: midX - 2, y: midY },
      { x: midX - 3, y: midY },
    ];
    this.dir = { x: 1, y: 0 };
    this.nextDir = { x: 1, y: 0 };

    this._pixelGeo = new THREE.PlaneGeometry(this.cell * 0.82, this.cell * 0.82);
    this._pixelMat = new THREE.MeshBasicMaterial({ color: LCD_ON_PIXEL, toneMapped: false });
    this.segmentMeshes = [];
    this._ensureSegmentMeshes();

    this.foodMesh = new THREE.Mesh(this._pixelGeo, this._pixelMat.clone());
    this.screenRoot.add(this.foodMesh);
    this.food = this._spawnFood();

    this._buildGameOverPlane();

    this.setScore(0);
    // A single continuous run, not a lives-based game — 0 keeps the
    // modal's lives HUD hidden instead of showing a misleading "3".
    this.lives = 0;
  }

  onKeyDown(code) {
    const d = DIRS[code];
    if (!d) return;
    if (d.x === -this.dir.x && d.y === -this.dir.y) return; // no reversing into yourself
    this.nextDir = d;
  }

  update(dt) {
    if (this.isGameOver) return;

    this.stepTimer += dt;
    if (this.stepTimer < this.stepInterval) return;
    this.stepTimer = 0;

    this.dir = this.nextDir;
    const head = this.snake[0];
    const newHead = { x: head.x + this.dir.x, y: head.y + this.dir.y };

    if (newHead.x < 0 || newHead.x >= this.cols || newHead.y < 0 || newHead.y >= this.rows) {
      this._die();
      return;
    }
    if (this.snake.some((seg) => seg.x === newHead.x && seg.y === newHead.y)) {
      this._die();
      return;
    }

    this.snake.unshift(newHead);

    if (newHead.x === this.food.x && newHead.y === this.food.y) {
      this.addScore(10);
      this.food = this._spawnFood();
      this.stepInterval = Math.max(STEP_MIN_SEC, this.stepInterval - STEP_SPEEDUP_PER_FOOD);
    } else {
      this.snake.pop();
    }
  }

  render() {
    this._ensureSegmentMeshes();
    this.snake.forEach((seg, i) => this._placePixel(this.segmentMeshes[i], seg.x, seg.y));
    this._placePixel(this.foodMesh, this.food.x, this.food.y);
    super.render();
  }

  _placePixel(mesh, gx, gy) {
    mesh.position.set(gx * this.cell + this.cell / 2, gy * this.cell + this.cell / 2, 0);
  }

  _ensureSegmentMeshes() {
    while (this.segmentMeshes.length < this.snake.length) {
      const mesh = new THREE.Mesh(this._pixelGeo, this._pixelMat);
      this.screenRoot.add(mesh);
      this.segmentMeshes.push(mesh);
    }
  }

  _spawnFood() {
    let cell;
    do {
      cell = { x: Math.floor(Math.random() * this.cols), y: Math.floor(Math.random() * this.rows) };
    } while (this.snake.some((seg) => seg.x === cell.x && seg.y === cell.y));
    return cell;
  }

  _die() {
    this.gameOver();
    this._showGameOver();
  }

  // =====================================================================
  // LCD screen dressing
  // =====================================================================

  _buildBezelAndScreen() {
    const bezel = new THREE.Mesh(
      new THREE.PlaneGeometry(this.width, this.height),
      new THREE.MeshBasicMaterial({ color: BEZEL })
    );
    bezel.position.set(this.width / 2, this.height / 2, -2);
    this.scene.add(bezel);

    this.screenW = this.cols * this.cell;
    this.screenH = this.rows * this.cell;
    const dotTexture = this._createGhostDotTexture();
    dotTexture.repeat.set(this.cols, this.rows);
    const lcd = new THREE.Mesh(
      new THREE.PlaneGeometry(this.screenW, this.screenH),
      new THREE.MeshBasicMaterial({ map: dotTexture, color: LCD_PANEL })
    );
    lcd.position.set(this.screenW / 2, this.screenH / 2, -1);
    this.screenRoot.add(lcd);
  }

  /** A small tileable texture: one faint "off" dot per grid cell — classic LCD ghosting. */
  _createGhostDotTexture() {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${new THREE.Color(LCD_OFF_DOT).getHexString()}`;
    const pad = size * 0.12;
    ctx.fillRect(pad, pad, size - pad * 2, size - pad * 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  _buildGameOverPlane() {
    this.gameOverTexture = new THREE.CanvasTexture(document.createElement('canvas'));
    const mat = new THREE.MeshBasicMaterial({ map: this.gameOverTexture, transparent: true, toneMapped: false });
    this.gameOverMesh = new THREE.Mesh(new THREE.PlaneGeometry(this.screenW, this.screenH), mat);
    this.gameOverMesh.position.set(this.screenW / 2, this.screenH / 2, 1);
    this.gameOverMesh.visible = false;
    this.screenRoot.add(this.gameOverMesh);
  }

  _showGameOver() {
    const canvas = this.gameOverTexture.image;
    canvas.width = 512;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(22, 34, 15, 0.72)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef6dd';
    ctx.font = '700 40px "Courier New", monospace';
    ctx.fillText('GAME OVER', canvas.width / 2, canvas.height / 2 - 12);
    ctx.font = '700 22px "Courier New", monospace';
    ctx.fillText(`SCORE ${this.score}`, canvas.width / 2, canvas.height / 2 + 30);
    this.gameOverTexture.needsUpdate = true;
    this.gameOverMesh.visible = true;
  }
}

import { BaseGame } from '../core/BaseGame.js';

const GRID_SIZE = 22;               // cells per row/column
const STEP_START_SEC = 0.14;        // seconds per grid step at start
const STEP_MIN_SEC = 0.06;          // fastest step (speed cap)
const STEP_SPEEDUP_PER_FOOD = 0.004;

const DIRS = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};

/**
 * Game 01 — Neon Snake (Endless Snake)
 * Grid-based snake with wall/self collision, accelerating difficulty,
 * and a synthwave neon-trail render style.
 */
export class EndlessSnakeGame extends BaseGame {
  init() {
    this.cell = this.width / GRID_SIZE;
    this.stepInterval = STEP_START_SEC;
    this.stepTimer = 0;

    const mid = Math.floor(GRID_SIZE / 2);
    this.snake = [
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid },
      { x: mid - 3, y: mid },
    ];
    this.dir = { x: 1, y: 0 };
    this.nextDir = { x: 1, y: 0 };
    this.food = this._spawnFood();
    this.particles = [];

    this.setScore(0);
    // Snake is a single continuous run, not a lives-based game — 0 keeps
    // the modal's lives HUD hidden instead of showing a misleading "3".
    this.lives = 0;
  }

  onKeyDown(code) {
    const d = DIRS[code];
    if (!d) return;
    // prevent reversing directly into the snake's own body
    if (d.x === -this.dir.x && d.y === -this.dir.y) return;
    this.nextDir = d;
  }

  update(dt) {
    if (this.isGameOver) return;

    // subtle floating particles for ambience (purely cosmetic)
    this.particles.forEach((p) => { p.life -= dt; });
    this.particles = this.particles.filter((p) => p.life > 0);

    this.stepTimer += dt;
    if (this.stepTimer < this.stepInterval) return;
    this.stepTimer = 0;

    this.dir = this.nextDir;
    const head = this.snake[0];
    const newHead = { x: head.x + this.dir.x, y: head.y + this.dir.y };

    // wall collision
    if (newHead.x < 0 || newHead.x >= GRID_SIZE || newHead.y < 0 || newHead.y >= GRID_SIZE) {
      this._die();
      return;
    }
    // self collision
    if (this.snake.some((seg) => seg.x === newHead.x && seg.y === newHead.y)) {
      this._die();
      return;
    }

    this.snake.unshift(newHead);

    if (newHead.x === this.food.x && newHead.y === this.food.y) {
      this.addScore(10);
      this._burst(newHead);
      this.food = this._spawnFood();
      this.stepInterval = Math.max(STEP_MIN_SEC, this.stepInterval - STEP_SPEEDUP_PER_FOOD);
    } else {
      this.snake.pop();
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // background grid
    ctx.fillStyle = '#050414';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.strokeStyle = 'rgba(0, 246, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * this.cell, 0);
      ctx.lineTo(i * this.cell, this.height);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * this.cell);
      ctx.lineTo(this.width, i * this.cell);
      ctx.stroke();
    }

    // food
    this._drawGlowCell(this.food.x, this.food.y, '#ff2bd6', 1);

    // snake
    this.snake.forEach((seg, i) => {
      const t = 1 - i / this.snake.length;
      const color = i === 0 ? '#39ff88' : '#00f6ff';
      this._drawGlowCell(seg.x, seg.y, color, 0.55 + t * 0.45);
    });

    // ambient particles
    this.particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 2, 2);
      ctx.globalAlpha = 1;
    });

    if (this.isGameOver) this._drawGameOver();
  }

  _drawGlowCell(gx, gy, color, alpha) {
    const ctx = this.ctx;
    const px = gx * this.cell;
    const py = gy * this.cell;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    const pad = 1.5;
    ctx.fillRect(px + pad, py + pad, this.cell - pad * 2, this.cell - pad * 2);
    ctx.restore();
  }

  _burst(cell) {
    for (let i = 0; i < 10; i++) {
      this.particles.push({
        x: cell.x * this.cell + this.cell / 2,
        y: cell.y * this.cell + this.cell / 2,
        color: ['#ff2bd6', '#ffe14d', '#00f6ff'][i % 3],
        life: 0.4,
        maxLife: 0.4,
      });
    }
  }

  _spawnFood() {
    let cell;
    do {
      cell = { x: Math.floor(Math.random() * GRID_SIZE), y: Math.floor(Math.random() * GRID_SIZE) };
    } while (this.snake?.some((seg) => seg.x === cell.x && seg.y === cell.y));
    return cell;
  }

  _die() {
    this.gameOver();
  }

  _drawGameOver() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(2, 1, 10, 0.65)';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff2bd6';
    ctx.font = 'bold 28px Orbitron, sans-serif';
    ctx.shadowColor = '#ff2bd6';
    ctx.shadowBlur = 16;
    ctx.fillText('GAME OVER', this.width / 2, this.height / 2 - 10);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#eef1ff';
    ctx.font = '16px Rajdhani, sans-serif';
    ctx.fillText(`score ${this.score}`, this.width / 2, this.height / 2 + 20);
  }
}

import { BaseGame } from '../core/BaseGame.js';

const PADDLE_W = 90;
const PADDLE_H = 12;
const PADDLE_SPEED = 480;
const BALL_RADIUS = 7;
const BALL_START_SPEED = 260;
const BALL_SPEED_GAIN = 6;         // added to speed per brick broken
const ROWS = 5;
const COLS = 9;
const BRICK_PAD = 6;
const BRICK_TOP_OFFSET = 46;

const ROW_COLORS = ['#ff2bd6', '#ff8a2b', '#ffe14d', '#39ff88', '#00f6ff'];
const ROW_SCORE = [10, 20, 30, 40, 50]; // higher rows worth more

/**
 * Game 21 — Brick Breaker
 * Paddle + ball physics with mouse/keyboard control, a 5x9 brick grid,
 * angled reflection off the paddle, and increasing ball speed.
 */
export class BrickBreakerGame extends BaseGame {
  init() {
    this.brickW = (this.width - BRICK_PAD * (COLS + 1)) / COLS;
    this.brickH = 20;

    this.paddle = { x: this.width / 2 - PADDLE_W / 2, y: this.height - 34, w: PADDLE_W, h: PADDLE_H };
    this._resetBall();
    this.bricks = this._buildBricks();
    this.particles = [];
    this.useMouse = false;

    this.setScore(0);
    this.lives = 3;
    this._emitLives();
  }

  onPointerMove(pos) {
    this.useMouse = true;
    this.paddle.x = Math.min(this.width - this.paddle.w, Math.max(0, pos.x - this.paddle.w / 2));
  }

  onPointerDown() {
    if (this.ball.stuck) this._launchBall();
  }

  onKeyDown(code) {
    if (code === 'Space' && this.ball.stuck) this._launchBall();
  }

  update(dt) {
    if (this.isGameOver) return;

    // keyboard paddle control (disabled the instant the mouse moves, re-enabled by key press)
    const left = this.isKeyDown('ArrowLeft') || this.isKeyDown('KeyA');
    const right = this.isKeyDown('ArrowRight') || this.isKeyDown('KeyD');
    if (left || right) this.useMouse = false;
    if (!this.useMouse) {
      if (left) this.paddle.x -= PADDLE_SPEED * dt;
      if (right) this.paddle.x += PADDLE_SPEED * dt;
      this.paddle.x = Math.min(this.width - this.paddle.w, Math.max(0, this.paddle.x));
    }

    const ball = this.ball;
    if (ball.stuck) {
      ball.x = this.paddle.x + this.paddle.w / 2;
      ball.y = this.paddle.y - BALL_RADIUS - 1;
    } else {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      // wall collisions
      if (ball.x - BALL_RADIUS < 0) { ball.x = BALL_RADIUS; ball.vx *= -1; }
      if (ball.x + BALL_RADIUS > this.width) { ball.x = this.width - BALL_RADIUS; ball.vx *= -1; }
      if (ball.y - BALL_RADIUS < 0) { ball.y = BALL_RADIUS; ball.vy *= -1; }

      // paddle collision
      const p = this.paddle;
      if (
        ball.vy > 0 &&
        ball.y + BALL_RADIUS >= p.y && ball.y - BALL_RADIUS <= p.y + p.h &&
        ball.x >= p.x && ball.x <= p.x + p.w
      ) {
        const hitPos = (ball.x - (p.x + p.w / 2)) / (p.w / 2); // -1..1
        const speed = Math.hypot(ball.vx, ball.vy);
        const angle = hitPos * (Math.PI / 3); // max 60deg off vertical
        ball.vx = speed * Math.sin(angle);
        ball.vy = -Math.abs(speed * Math.cos(angle));
        ball.y = p.y - BALL_RADIUS - 0.5;
      }

      // brick collisions
      this._resolveBrickCollisions();

      // fell below paddle -> lose life
      if (ball.y - BALL_RADIUS > this.height) {
        this.loseLife();
        if (!this.isGameOver) this._resetBall();
      }
    }

    this.particles.forEach((pt) => { pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; });
    this.particles = this.particles.filter((pt) => pt.life > 0);

    if (this.bricks.every((b) => b.broken)) this._win();
  }

  render() {
    const ctx = this.ctx;
    ctx.fillStyle = '#040311';
    ctx.fillRect(0, 0, this.width, this.height);

    // bricks
    this.bricks.forEach((b) => {
      if (b.broken) return;
      ctx.save();
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 8;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(b.x, b.y, this.brickW, this.brickH);
      ctx.restore();
    });

    // particles
    this.particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 3, 3);
    });
    ctx.globalAlpha = 1;

    // paddle
    ctx.save();
    ctx.fillStyle = '#00f6ff';
    ctx.shadowColor = '#00f6ff';
    ctx.shadowBlur = 14;
    ctx.fillRect(this.paddle.x, this.paddle.y, this.paddle.w, this.paddle.h);
    ctx.restore();

    // ball
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(this.ball.x, this.ball.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (this.ball.stuck && !this.isGameOver) {
      ctx.fillStyle = 'rgba(238,241,255,0.65)';
      ctx.font = '13px Rajdhani, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('click / space to launch', this.width / 2, this.height - 8);
    }

    if (this.isGameOver) this._drawEndScreen(this._won ? 'YOU WIN' : 'GAME OVER', this._won ? '#39ff88' : '#ff2bd6');
  }

  // ======================================================================
  _buildBricks() {
    const bricks = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        bricks.push({
          x: BRICK_PAD + c * (this.brickW + BRICK_PAD),
          y: BRICK_TOP_OFFSET + r * (this.brickH + BRICK_PAD),
          broken: false,
          color: ROW_COLORS[r],
          score: ROW_SCORE[r],
        });
      }
    }
    return bricks;
  }

  _resetBall() {
    this.ball = { x: this.width / 2, y: this.paddle.y - BALL_RADIUS - 1, vx: 0, vy: 0, stuck: true };
  }

  _launchBall() {
    const angle = -Math.PI / 2 + (Math.random() * 0.6 - 0.3);
    this.ball.vx = Math.sin(angle) * BALL_START_SPEED;
    this.ball.vy = -Math.abs(Math.cos(angle) * BALL_START_SPEED);
    this.ball.stuck = false;
  }

  _resolveBrickCollisions() {
    const ball = this.ball;
    for (const b of this.bricks) {
      if (b.broken) continue;
      if (
        ball.x + BALL_RADIUS < b.x || ball.x - BALL_RADIUS > b.x + this.brickW ||
        ball.y + BALL_RADIUS < b.y || ball.y - BALL_RADIUS > b.y + this.brickH
      ) continue;

      b.broken = true;
      this.addScore(b.score);
      this._burst(b.x + this.brickW / 2, b.y + this.brickH / 2, b.color);

      // decide bounce axis by measuring overlap depth
      const overlapX = Math.min(ball.x + BALL_RADIUS - b.x, b.x + this.brickW - (ball.x - BALL_RADIUS));
      const overlapY = Math.min(ball.y + BALL_RADIUS - b.y, b.y + this.brickH - (ball.y - BALL_RADIUS));
      if (overlapX < overlapY) ball.vx *= -1; else ball.vy *= -1;

      const speed = Math.hypot(ball.vx, ball.vy) + BALL_SPEED_GAIN;
      const dirX = ball.vx / Math.hypot(ball.vx, ball.vy);
      const dirY = ball.vy / Math.hypot(ball.vx, ball.vy);
      ball.vx = dirX * speed;
      ball.vy = dirY * speed;
      break; // one brick per frame keeps physics predictable
    }
  }

  _burst(x, y, color) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 100;
      this.particles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, color, life: 0.4, maxLife: 0.4 });
    }
  }

  _win() {
    this._won = true;
    this.gameOver();
  }

  _drawEndScreen(title, color) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(2, 1, 10, 0.65)';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.font = 'bold 26px Orbitron, sans-serif';
    ctx.shadowColor = color;
    ctx.shadowBlur = 16;
    ctx.fillText(title, this.width / 2, this.height / 2 - 10);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#eef1ff';
    ctx.font = '16px Rajdhani, sans-serif';
    ctx.fillText(`score ${this.score}`, this.width / 2, this.height / 2 + 20);
  }
}

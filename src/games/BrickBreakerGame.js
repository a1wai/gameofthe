import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const PADDLE_W = 100;
const PADDLE_H = 14;
const PADDLE_MARGIN = 34;
const PADDLE_SPEED = 480;
const BALL_RADIUS = 8;
const BALL_START_SPEED = 260;
const BALL_SPEED_GAIN = 6;
const ROWS = 5;
const COLS = 9;
const BRICK_PAD = 7;
const BRICK_H = 22;
const BRICK_TOP_MARGIN = 60;

// Row gem palette, top row (row 0, hardest to reach) worth the most.
const ROW_GEMS = [
  { color: 0xd94fd9, score: 50 }, // amethyst
  { color: 0x4fb4d9, score: 40 }, // sapphire
  { color: 0x4fd97a, score: 30 }, // emerald
  { color: 0xd9c14f, score: 20 }, // citrine
  { color: 0xd9704f, score: 10 }, // garnet
];

/**
 * Game 21 — Brick Breaker, reimagined as a crystal cavern: faceted gem
 * bricks lit by cool cave-glow point lights, a glowing orb ball, a dark
 * metallic paddle, shattering gem-shard particles on every break.
 */
export class BrickBreakerGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this._initLighting();
    this._buildBackdrop();

    this.brickW = (this.width - BRICK_PAD * (COLS + 1)) / COLS;
    this.paddle = { x: this.width / 2 - PADDLE_W / 2, y: PADDLE_MARGIN, w: PADDLE_W, h: PADDLE_H };
    this._buildPaddleMesh();
    this._buildBallMesh();
    this._resetBall();

    this.bricks = this._buildBricks();
    this.shards = [];
    this.shardPool = [];
    this.useMouse = false;
    this._won = false;
    this._buildEndPlane();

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
      ball.y = this.paddle.y + this.paddle.h + BALL_RADIUS + 1;
    } else {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      if (ball.x - BALL_RADIUS < 0) { ball.x = BALL_RADIUS; ball.vx *= -1; }
      if (ball.x + BALL_RADIUS > this.width) { ball.x = this.width - BALL_RADIUS; ball.vx *= -1; }
      if (ball.y + BALL_RADIUS > this.height) { ball.y = this.height - BALL_RADIUS; ball.vy *= -1; }

      const p = this.paddle;
      if (
        ball.vy < 0 &&
        ball.y - BALL_RADIUS <= p.y + p.h && ball.y + BALL_RADIUS >= p.y &&
        ball.x >= p.x && ball.x <= p.x + p.w
      ) {
        const hitPos = (ball.x - (p.x + p.w / 2)) / (p.w / 2);
        const speed = Math.hypot(ball.vx, ball.vy);
        const angle = hitPos * (Math.PI / 3);
        ball.vx = speed * Math.sin(angle);
        ball.vy = Math.abs(speed * Math.cos(angle));
        ball.y = p.y + p.h + BALL_RADIUS + 0.5;
      }

      this._resolveBrickCollisions();

      if (ball.y + BALL_RADIUS < 0) {
        this.loseLife();
        if (!this.isGameOver) this._resetBall();
        else this._showEndPlane();
      }
    }

    this.shards.forEach((s) => {
      s.life -= dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy -= 260 * dt; s.rot += s.rotSpeed * dt;
    });
    this._reapShards();

    if (this.bricks.every((b) => b.broken)) this._win();
  }

  render() {
    this.paddleMesh.position.set(this.paddle.x + this.paddle.w / 2, this.paddle.y + this.paddle.h / 2, 0);
    this.paddleGlow.position.copy(this.paddleMesh.position);
    this.ballMesh.position.set(this.ball.x, this.ball.y, 0);
    this.shards.forEach((s) => {
      s.mesh.position.set(s.x, s.y, 0);
      s.mesh.rotation.z = s.rot;
      s.mesh.material.opacity = Math.max(0, s.life / s.maxLife);
      s.mesh.visible = true;
    });
    super.render();
  }

  // ======================================================================
  _initLighting() {
    this.scene.add(new THREE.AmbientLight(0x2a2440, 0.65));
    const cool = new THREE.PointLight(0x6a7fd9, 60, this.width * 1.2, 2);
    cool.position.set(this.width * 0.25, this.height * 0.7, 80);
    this.scene.add(cool);
    const warm = new THREE.PointLight(0xd98f6a, 40, this.width * 1.2, 2);
    warm.position.set(this.width * 0.8, this.height * 0.2, 80);
    this.scene.add(warm);
  }

  _buildBackdrop() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 1.4);
    grad.addColorStop(0, '#241f38');
    grad.addColorStop(1, '#0a0814');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(this.width, this.height),
      new THREE.MeshBasicMaterial({ map: texture })
    );
    backdrop.position.set(this.width / 2, this.height / 2, -10);
    this.scene.add(backdrop);
  }

  _buildPaddleMesh() {
    const geo = new THREE.BoxGeometry(this.paddle.w, this.paddle.h, this.paddle.h);
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a2438, roughness: 0.3, metalness: 0.75 });
    this.paddleMesh = new THREE.Mesh(geo, mat);
    this.scene.add(this.paddleMesh);

    const glowGeo = new THREE.BoxGeometry(this.paddle.w - 6, 3, this.paddle.h + 1);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xbfe8ff, toneMapped: false });
    this.paddleGlow = new THREE.Mesh(glowGeo, glowMat);
    this.paddleGlow.position.z = 0.1;
    this.scene.add(this.paddleGlow);
  }

  _buildBallMesh() {
    const geo = new THREE.SphereGeometry(BALL_RADIUS, 16, 16);
    const mat = new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xfff6e0, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.1 });
    this.ballMesh = new THREE.Mesh(geo, mat);
    this.scene.add(this.ballMesh);
  }

  _buildBricks() {
    const bricks = [];
    const brickGeo = new THREE.BoxGeometry(this.brickW, BRICK_H, BRICK_H);
    for (let r = 0; r < ROWS; r++) {
      const rowTop = this.height - BRICK_TOP_MARGIN - r * (BRICK_H + BRICK_PAD);
      const gem = ROW_GEMS[r];
      for (let c = 0; c < COLS; c++) {
        const x = BRICK_PAD + c * (this.brickW + BRICK_PAD);
        const y = rowTop - BRICK_H;
        const mat = new THREE.MeshStandardMaterial({
          color: gem.color, emissive: gem.color, emissiveIntensity: 0.35,
          roughness: 0.15, metalness: 0.2,
        });
        const mesh = new THREE.Mesh(brickGeo, mat);
        mesh.position.set(x + this.brickW / 2, y + BRICK_H / 2, 0);
        this.scene.add(mesh);
        bricks.push({ x, y, w: this.brickW, h: BRICK_H, broken: false, color: gem.color, score: gem.score, mesh });
      }
    }
    return bricks;
  }

  _resetBall() {
    this.ball = { x: this.width / 2, y: this.paddle.y + this.paddle.h + BALL_RADIUS + 1, vx: 0, vy: 0, stuck: true };
  }

  _launchBall() {
    const angle = Math.PI / 2 + (Math.random() * 0.6 - 0.3);
    this.ball.vx = Math.cos(angle) * BALL_START_SPEED;
    this.ball.vy = Math.abs(Math.sin(angle) * BALL_START_SPEED);
    this.ball.stuck = false;
  }

  _resolveBrickCollisions() {
    const ball = this.ball;
    for (const b of this.bricks) {
      if (b.broken) continue;
      if (
        ball.x + BALL_RADIUS < b.x || ball.x - BALL_RADIUS > b.x + b.w ||
        ball.y + BALL_RADIUS < b.y || ball.y - BALL_RADIUS > b.y + b.h
      ) continue;

      b.broken = true;
      b.mesh.visible = false;
      this.addScore(b.score);
      this._shatter(b.x + b.w / 2, b.y + b.h / 2, b.color);

      const overlapX = Math.min(ball.x + BALL_RADIUS - b.x, b.x + b.w - (ball.x - BALL_RADIUS));
      const overlapY = Math.min(ball.y + BALL_RADIUS - b.y, b.y + b.h - (ball.y - BALL_RADIUS));
      if (overlapX < overlapY) ball.vx *= -1; else ball.vy *= -1;

      const speed = Math.hypot(ball.vx, ball.vy) + BALL_SPEED_GAIN;
      const mag = Math.hypot(ball.vx, ball.vy);
      ball.vx = (ball.vx / mag) * speed;
      ball.vy = (ball.vy / mag) * speed;
      break;
    }
  }

  _shatter(x, y, color) {
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 140;
      const s = this.shardPool.pop() || this._makeShard();
      s.mesh.material.color.set(color);
      s.x = x; s.y = y;
      s.vx = Math.cos(a) * speed; s.vy = Math.sin(a) * speed;
      s.rot = Math.random() * Math.PI; s.rotSpeed = (Math.random() - 0.5) * 6;
      s.life = s.maxLife = 0.6;
      this.shards.push(s);
    }
  }

  _makeShard() {
    const geo = new THREE.PlaneGeometry(5, 5);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);
    return { mesh };
  }

  _reapShards() {
    for (let i = this.shards.length - 1; i >= 0; i--) {
      if (this.shards[i].life <= 0) {
        const [s] = this.shards.splice(i, 1);
        s.mesh.visible = false;
        this.shardPool.push(s);
      }
    }
  }

  _win() {
    this._won = true;
    this.gameOver();
    this._showEndPlane();
  }

  _buildEndPlane() {
    this.endTexture = new THREE.CanvasTexture(document.createElement('canvas'));
    const mat = new THREE.MeshBasicMaterial({ map: this.endTexture, transparent: true, toneMapped: false });
    this.endMesh = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), mat);
    this.endMesh.position.set(this.width / 2, this.height / 2, 5);
    this.endMesh.visible = false;
    this.scene.add(this.endMesh);
  }

  _showEndPlane() {
    const canvas = this.endTexture.image;
    canvas.width = 512;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(10, 8, 20, 0.72)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = this._won ? '#7ae0a0' : '#e08a7a';
    ctx.font = '700 40px Georgia, serif';
    ctx.fillText(this._won ? 'CAVERN CLEARED' : 'CAVE-IN', canvas.width / 2, canvas.height / 2 - 12);
    ctx.fillStyle = '#f3e6c8';
    ctx.font = '600 22px Georgia, serif';
    ctx.fillText(`SCORE ${this.score}`, canvas.width / 2, canvas.height / 2 + 30);
    this.endTexture.needsUpdate = true;
    this.endMesh.visible = true;
  }
}

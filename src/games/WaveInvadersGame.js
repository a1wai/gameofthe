import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const COLS = 8;
const ROWS = 4;
const AMBER = 0xffb020;
const MARCH_SPEED_START = 22;
const DESCEND_STEP = 18;
const FIRE_CHANCE_PER_SEC = 0.35;
const BULLET_SPEED = 260;
const PLAYER_SPEED = 320;

// 8x8 boolean pixel-art invader sprites (two alternating "walk" frames not
// needed — a single silhouette per row-type reads fine at this scale).
const SPRITES = [
  [ // "squid" — top rows
    '..####..', '.######.', '##.##.##', '########',
    '..#..#..', '.#.##.#.', '#.#..#.#', '.#....#.',
  ],
  [ // "crab" — lower rows
    '#.#..#.#', '..######', '.########', '##.##.##.',
    '########', '..#..#..', '.#....#.', '#......#',
  ],
];

function key(gx, gy) { return `${gx},${gy}`; }

/**
 * Game 12 — Wave Invaders, rendered as a single-color amber terminal
 * (warm phosphor instead of Asteroids' cool green): blocky pixel-art
 * invaders marching in formation, a turret at the bottom, waves that
 * get faster the fewer aliens remain.
 */
export class WaveInvadersGame extends BaseGame {
  static crtEffect = true;

  init() {
    this.useOrthoWorld();
    this._buildScanBackdrop();

    this.spriteTextures = SPRITES.map((rows) => this._spriteTexture(rows));

    this.player = { x: this.width / 2, y: 40, w: 46, h: 18 };
    this._buildPlayerMesh();

    this.bullets = [];
    this.bulletPool = [];
    this.enemyBullets = [];
    this.enemyBulletPool = [];

    this.wave = 1;
    this.setScore(0);
    this.lives = 3;
    this._emitLives();

    this._spawnWave();
  }

  onKeyDown(code) {
    if (code === 'Space') this._tryFire();
  }

  update(dt) {
    if (this.isGameOver) return;

    if (this.isKeyDown('ArrowLeft') || this.isKeyDown('KeyA')) this.player.x -= PLAYER_SPEED * dt;
    if (this.isKeyDown('ArrowRight') || this.isKeyDown('KeyD')) this.player.x += PLAYER_SPEED * dt;
    this.player.x = Math.min(this.width - this.player.w / 2, Math.max(this.player.w / 2, this.player.x));
    if (this.isKeyDown('Space')) this._tryFire();
    this.fireTimer = Math.max(0, (this.fireTimer || 0) - dt);

    this._updateFormation(dt);
    this._updateBullets(dt);
    this._updateEnemyFire(dt);
    this._checkCollisions();

    if (this.aliens.every((a) => !a.alive)) this._nextWave();
  }

  render() {
    this.playerMesh.position.set(this.player.x, this.player.y, 0);
    this.aliens.forEach((a) => {
      a.mesh.visible = a.alive;
      if (a.alive) a.mesh.position.set(this.formationX + a.col * this.spacing, this.formationY - a.row * this.spacing, 0);
    });
    this.bullets.forEach((b) => { b.mesh.position.set(b.x, b.y, 0); b.mesh.visible = true; });
    this.enemyBullets.forEach((b) => { b.mesh.position.set(b.x, b.y, 0); b.mesh.visible = true; });
    super.render();
  }

  // ======================================================================
  _buildScanBackdrop() {
    this.scene.background = new THREE.Color(0x0a0700);
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0a0700';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255, 176, 32, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, size / 2); ctx.lineTo(size, size / 2); ctx.stroke();
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(this.width / size, this.height / size);
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), new THREE.MeshBasicMaterial({ map: tex }));
    backdrop.position.set(this.width / 2, this.height / 2, -5);
    this.scene.add(backdrop);
  }

  _spriteTexture(rows) {
    const px = 8;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = rows.length * px;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${new THREE.Color(AMBER).getHexString()}`;
    rows.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        if (row[rx] === '#') ctx.fillRect(rx * px, (rows.length - 1 - ry) * px, px, px);
      }
    });
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    return tex;
  }

  _buildPlayerMesh() {
    const geo = new THREE.PlaneGeometry(this.player.w, this.player.h);
    const mat = new THREE.MeshBasicMaterial({ color: AMBER, toneMapped: false });
    this.playerMesh = new THREE.Mesh(geo, mat);
    this.scene.add(this.playerMesh);
  }

  _spawnWave() {
    this.spacing = Math.min(this.width / (COLS + 2), 56);
    this.formationX = (this.width - (COLS - 1) * this.spacing) / 2;
    this.formationY = this.height - 60;
    this.marchDir = 1;
    this.marchSpeed = MARCH_SPEED_START + (this.wave - 1) * 6;

    const geo = new THREE.PlaneGeometry(this.spacing * 0.7, this.spacing * 0.7);
    this.aliens = [];
    for (let row = 0; row < ROWS; row++) {
      const tex = this.spriteTextures[row % this.spriteTextures.length];
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false });
      for (let col = 0; col < COLS; col++) {
        const mesh = new THREE.Mesh(geo, mat);
        this.scene.add(mesh);
        this.aliens.push({ row, col, alive: true, mesh });
      }
    }
  }

  _updateFormation(dt) {
    this.formationX += this.marchDir * this.marchSpeed * dt;
    const hitEdge = this.formationX <= this.spacing * 0.5 || this.formationX + (COLS - 1) * this.spacing >= this.width - this.spacing * 0.5;
    if (hitEdge) {
      this.marchDir *= -1;
      this.formationY -= DESCEND_STEP;
    }

    const lowestAlien = this.aliens.filter((a) => a.alive).reduce((min, a) => Math.min(min, this.formationY - a.row * this.spacing), Infinity);
    if (lowestAlien !== Infinity && lowestAlien <= this.player.y + this.player.h) this.gameOver();
  }

  _tryFire() {
    if (this.fireTimer > 0) return;
    this.fireTimer = 0.3;
    const b = this.bulletPool.pop() || this._makeBullet(AMBER);
    b.x = this.player.x; b.y = this.player.y + this.player.h; b.vy = BULLET_SPEED;
    this.bullets.push(b);
  }

  _makeBullet(color) {
    const geo = new THREE.PlaneGeometry(3, 14);
    const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);
    return { mesh };
  }

  _updateBullets(dt) {
    this.bullets.forEach((b) => { b.y += b.vy * dt; });
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      if (this.bullets[i].y > this.height + 20) {
        const [b] = this.bullets.splice(i, 1);
        b.mesh.visible = false;
        this.bulletPool.push(b);
      }
    }
    this.enemyBullets.forEach((b) => { b.y += b.vy * dt; });
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      if (this.enemyBullets[i].y < -20) {
        const [b] = this.enemyBullets.splice(i, 1);
        b.mesh.visible = false;
        this.enemyBulletPool.push(b);
      }
    }
  }

  _updateEnemyFire(dt) {
    if (Math.random() < FIRE_CHANCE_PER_SEC * dt) {
      const alive = this.aliens.filter((a) => a.alive);
      if (alive.length === 0) return;
      const shooter = alive[Math.floor(Math.random() * alive.length)];
      const b = this.enemyBulletPool.pop() || this._makeBullet(0xff5533);
      b.x = this.formationX + shooter.col * this.spacing;
      b.y = this.formationY - shooter.row * this.spacing;
      b.vy = -BULLET_SPEED * 0.65;
      this.enemyBullets.push(b);
    }
  }

  _checkCollisions() {
    for (const b of this.bullets) {
      for (const a of this.aliens) {
        if (!a.alive) continue;
        const ax = this.formationX + a.col * this.spacing;
        const ay = this.formationY - a.row * this.spacing;
        if (Math.abs(b.x - ax) < this.spacing * 0.4 && Math.abs(b.y - ay) < this.spacing * 0.4) {
          a.alive = false;
          b.y = this.height + 999; // marks it for reap next update
          this.addScore((ROWS - a.row) * 10);
          break;
        }
      }
    }
    for (const b of this.enemyBullets) {
      if (Math.abs(b.x - this.player.x) < this.player.w / 2 && Math.abs(b.y - this.player.y) < this.player.h) {
        b.y = -999;
        this.loseLife();
      }
    }
  }

  _nextWave() {
    this.aliens.forEach((a) => { a.mesh.geometry.dispose(); this.scene.remove(a.mesh); });
    // materials are shared per-row (2 total) — dispose once each, harmless if repeated
    this.aliens.forEach((a) => a.mesh.material.dispose());
    this.wave += 1;
    this._spawnWave();
  }
}

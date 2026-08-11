import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const GRAVITY = 1500;
const BOUNCE_VELOCITY = 620;
const MOVE_SPEED = 260;
const DASH_SPEED = 640;
const DASH_DURATION = 0.16;
const DASH_COOLDOWN = 0.6;
const PLATFORM_W = 70;
const PLATFORM_H = 14;
const GAP_MIN = 70;
const GAP_MAX = 130;
const FALL_DEATH_MARGIN = 120;

/**
 * Game 32 — Ninja Dash: an ink-wash vertical climb. Black void, brush-
 * stroke platforms, a red-sashed silhouette bouncing upward. Dash left
 * or right mid-air to cross the widest gaps.
 */
export class NinjaDashGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this.scene.background = new THREE.Color(0x0c0c10);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1));

    this.player = { x: this.width / 2, y: 60, vx: 0, vy: BOUNCE_VELOCITY };
    this.facing = 1;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.scrollY = 0;
    this.maxHeight = 0;

    this._buildPlayer();
    this._buildInkTexture();
    this.platforms = [];
    this.nextPlatformY = 0;
    for (let i = 0; i < 14; i++) this._addPlatform();

    this.setScore(0);
    this.lives = 0; // endless climber — one run, score is peak height
  }

  onKeyDown(code) {
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space') this._tryDash();
  }

  update(dt) {
    if (this.isGameOver) return;

    const left = this.isKeyDown('ArrowLeft') || this.isKeyDown('KeyA');
    const right = this.isKeyDown('ArrowRight') || this.isKeyDown('KeyD');
    if (left) this.facing = -1;
    if (right) this.facing = 1;

    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.player.vx = this.facing * DASH_SPEED;
    } else {
      this.player.vx = (left ? -1 : 0) + (right ? 1 : 0);
      this.player.vx *= MOVE_SPEED;
      this.player.vy -= GRAVITY * dt;
    }

    this.player.x += this.player.vx * dt;
    if (this.player.x < 10) this.player.x = this.width - 10;
    if (this.player.x > this.width - 10) this.player.x = 10;
    this.player.y += this.player.vy * dt;

    if (this.player.vy < 0) {
      for (const p of this.platforms) {
        if (Math.abs(this.player.x - p.x) < PLATFORM_W / 2 + 10 && this.player.y - p.y < 16 && this.player.y - p.y > -10) {
          this.player.vy = BOUNCE_VELOCITY;
          break;
        }
      }
    }

    this.maxHeight = Math.max(this.maxHeight, this.player.y);
    this.setScore(Math.floor(this.maxHeight / 10));

    const targetScroll = Math.max(0, this.player.y - this.height * 0.45);
    this.scrollY += (targetScroll - this.scrollY) * Math.min(1, dt * 4);

    if (this.player.y - this.scrollY < -FALL_DEATH_MARGIN) { this.gameOver(); return; }

    this._recyclePlatforms();
  }

  render() {
    this.playerMesh.position.set(this.player.x, this.player.y - this.scrollY, 0.5);
    this.playerMesh.rotation.z = Math.min(0.5, Math.max(-0.5, -this.player.vx * 0.001));
    this.platforms.forEach((p) => { p.mesh.position.y = p.y - this.scrollY; });
    super.render();
  }

  // ======================================================================
  _buildPlayer() {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(18, 26, 12), new THREE.MeshBasicMaterial({ color: 0x111114 }));
    group.add(body);
    const sash = new THREE.Mesh(new THREE.PlaneGeometry(20, 5), new THREE.MeshBasicMaterial({ color: 0xb8342a }));
    sash.position.set(0, 6, 6.1);
    group.add(sash);
    this.playerMesh = group;
    this.scene.add(group);
  }

  /** A rough ink-brush stroke texture used for every platform. */
  _buildInkTexture() {
    const w = 128, h = 32;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#e8e4dc';
    ctx.beginPath();
    ctx.moveTo(4, h * 0.5);
    for (let x = 0; x <= w; x += 8) {
      ctx.lineTo(x, h * 0.5 + Math.sin(x * 0.3) * 4 - 6);
    }
    for (let x = w; x >= 0; x -= 8) {
      ctx.lineTo(x, h * 0.5 + Math.cos(x * 0.25) * 4 + 6);
    }
    ctx.closePath();
    ctx.fill();
    this.platformTexture = new THREE.CanvasTexture(canvas);
    this.platformTexture.colorSpace = THREE.SRGBColorSpace;
    this.platformGeo = new THREE.PlaneGeometry(PLATFORM_W, PLATFORM_H * 2.2);
    this.platformMat = new THREE.MeshBasicMaterial({ map: this.platformTexture, transparent: true });
  }

  _addPlatform() {
    const y = this.nextPlatformY;
    const x = 40 + Math.random() * (this.width - 80);
    const mesh = new THREE.Mesh(this.platformGeo, this.platformMat);
    mesh.position.set(x, y, 0);
    this.scene.add(mesh);
    this.platforms.push({ x, y, mesh });
    this.nextPlatformY += GAP_MIN + Math.random() * (GAP_MAX - GAP_MIN);
  }

  _recyclePlatforms() {
    while (this.platforms.length && this.platforms[0].y - this.scrollY < -80) {
      const [p] = this.platforms.splice(0, 1);
      this.scene.remove(p.mesh);
    }
    while (this.nextPlatformY - this.scrollY < this.height + 100) this._addPlatform();
  }

  _tryDash() {
    if (this.dashCooldown > 0) return;
    this.dashTimer = DASH_DURATION;
    this.dashCooldown = DASH_COOLDOWN;
  }
}

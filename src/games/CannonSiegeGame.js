import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const GRAVITY = 380;
const MAX_POWER = 560;
const CHARGE_RATE = 560;
const GROUND_BASE = 60;
const CANNON_X_FRAC = 0.1;
const SHOTS_PER_WAVE = 6;
const BLOCK_SIZE = 26;

/**
 * Game 24 — Cannon Siege: a warm dusk battlefield, a wood-and-iron
 * cannon on the left, and a stone castle to knock down on the right.
 * Set your angle, charge your power, and clear each wave before you
 * run out of shot.
 */
export class CannonSiegeGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this.angle = 35;
    this.power = 0;
    this.charging = false;
    this.shotsLeft = SHOTS_PER_WAVE;
    this.wave = 1;
    this.ball = null;
    this.debris = [];
    this.debrisPool = [];

    this.setScore(0);
    this.lives = 3;
    this._emitLives();

    this._buildSky();
    this._buildGround();
    this._buildCannon();
    this._buildPowerBar();
    this._buildCastle();
  }

  onKeyDown(code) {
    if (code === 'Space' && !this.charging && !this.ball) this.charging = true;
  }

  onKeyUp(code) {
    if (code === 'Space' && this.charging) this._fire();
  }

  update(dt) {
    if (this.isGameOver) return;

    if (!this.ball) {
      if (this.isKeyDown('ArrowUp')) this.angle = Math.min(80, this.angle + 50 * dt);
      if (this.isKeyDown('ArrowDown')) this.angle = Math.max(5, this.angle - 50 * dt);
      if (this.charging) this.power = Math.min(MAX_POWER, this.power + CHARGE_RATE * dt);
    } else {
      this._simulateBall(dt);
    }

    // Runs regardless of ball state — debris from a hit must keep decaying
    // between shots, not just while a cannonball happens to be in flight.
    this.debris.forEach((d) => { d.life -= dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy -= GRAVITY * 0.6 * dt; d.rot += d.rotSpeed * dt; });
    this._reapDebris();
  }

  render() {
    const rad = (this.angle * Math.PI) / 180;
    this.cannonBarrel.rotation.z = rad;
    this.powerBarFill.scale.x = this.power / MAX_POWER;
    this.powerBarGroup.visible = this.charging;
    if (this.ball) this.ballMesh.position.set(this.ball.x, this.ball.y, 1);
    this.ballMesh.visible = !!this.ball;

    this.blocks.forEach((b) => { b.mesh.position.set(b.x, b.y, 0); });
    this.debris.forEach((d) => {
      d.mesh.position.set(d.x, d.y, 0);
      d.mesh.rotation.z = d.rot;
      d.mesh.material.opacity = Math.max(0, d.life / d.maxLife);
    });

    super.render();
  }

  // ======================================================================
  _buildSky() {
    const canvas = document.createElement('canvas');
    canvas.width = 4; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#3a2a4a');
    grad.addColorStop(0.5, '#a35a4a');
    grad.addColorStop(1, '#e0a468');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), new THREE.MeshBasicMaterial({ map: tex }));
    sky.position.set(this.width / 2, this.height / 2, -10);
    this.scene.add(sky);
    this.scene.add(new THREE.AmbientLight(0xffe8d0, 1.1));
  }

  _buildGround() {
    // Plane's top edge sits exactly at the GROUND_BASE surface line; the
    // rest extends well below world y=0 so it always fills the screen
    // down to the bottom edge regardless of canvas aspect.
    const groundHeight = GROUND_BASE + 200;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(this.width, groundHeight),
      new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.95 })
    );
    ground.position.set(this.width / 2, GROUND_BASE - groundHeight / 2, -0.2);
    this.scene.add(ground);
    this.scene.add(new THREE.HemisphereLight(0xffe8d0, 0x2a1c14, 0.5));
  }

  _buildCannon() {
    this.cannonX = this.width * CANNON_X_FRAC;
    const base = new THREE.Mesh(new THREE.BoxGeometry(30, 20, 20), new THREE.MeshStandardMaterial({ color: 0x5a4530, roughness: 0.8 }));
    base.position.set(this.cannonX, GROUND_BASE + 10, 0);
    this.scene.add(base);

    const barrelGeo = new THREE.CylinderGeometry(6, 7, 42, 12);
    barrelGeo.rotateZ(Math.PI / 2);
    barrelGeo.translate(21, 0, 0);
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, metalness: 0.6, roughness: 0.4 });
    this.cannonBarrel = new THREE.Mesh(barrelGeo, barrelMat);
    this.cannonBarrel.position.set(this.cannonX, GROUND_BASE + 16, 0);
    this.scene.add(this.cannonBarrel);

    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(7, 12, 12), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5 }));
    this.scene.add(this.ballMesh);
  }

  _buildPowerBar() {
    this.powerBarGroup = new THREE.Group();
    this.powerBarGroup.position.set(this.width / 2, this.height - 24, 2);
    this.scene.add(this.powerBarGroup);
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(140, 10), new THREE.MeshBasicMaterial({ color: 0x2a1c14 }));
    this.powerBarGroup.add(bg);
    const fillGeo = new THREE.PlaneGeometry(136, 6);
    fillGeo.translate(68, 0, 0.1);
    this.powerBarFill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: 0xe0a468 }));
    this.powerBarFill.position.x = -68;
    this.powerBarGroup.add(this.powerBarFill);
  }

  _buildCastle() {
    this._clearCastle();
    const cols = Math.min(3 + this.wave, 7);
    const rows = Math.min(3 + Math.floor(this.wave / 2), 6);
    const originX = this.width * 0.62;
    this.blocks = [];
    const geo = new THREE.BoxGeometry(BLOCK_SIZE * 0.92, BLOCK_SIZE * 0.92, BLOCK_SIZE);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const mat = new THREE.MeshStandardMaterial({ color: 0x8a8070, roughness: 0.85 });
        const mesh = new THREE.Mesh(geo, mat);
        this.scene.add(mesh);
        this.blocks.push({
          x: originX + c * BLOCK_SIZE,
          y: GROUND_BASE + BLOCK_SIZE / 2 + r * BLOCK_SIZE,
          mesh,
        });
      }
    }
    this.shotsLeft = SHOTS_PER_WAVE;
  }

  _clearCastle() {
    this.blocks?.forEach((b) => { b.mesh.geometry.dispose(); b.mesh.material.dispose(); this.scene.remove(b.mesh); });
  }

  _fire() {
    this.charging = false;
    if (this.shotsLeft <= 0) return;
    this.shotsLeft -= 1;
    const rad = (this.angle * Math.PI) / 180;
    this.ball = {
      x: this.cannonX + Math.cos(rad) * 42,
      y: GROUND_BASE + 16 + Math.sin(rad) * 42,
      vx: Math.cos(rad) * this.power,
      vy: Math.sin(rad) * this.power,
    };
    this.power = 0;
  }

  _simulateBall(dt) {
    const b = this.ball;
    b.vy -= GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    for (const block of this.blocks) {
      if (Math.abs(b.x - block.x) < BLOCK_SIZE * 0.6 && Math.abs(b.y - block.y) < BLOCK_SIZE * 0.6) {
        this._destroyBlock(block);
        this.ball = null;
        this._checkWaveEnd();
        return;
      }
    }

    if (b.y < 0 || b.x > this.width + 20 || b.x < -20) {
      this.ball = null;
      this._checkWaveEnd();
    }
  }

  _destroyBlock(block) {
    this.blocks = this.blocks.filter((b) => b !== block);
    this.addScore(20);
    for (let i = 0; i < 6; i++) {
      const d = this.debrisPool.pop() || this._makeDebris();
      d.mesh.material.color.set(0x8a8070);
      d.x = block.x; d.y = block.y;
      const a = Math.random() * Math.PI * 2;
      d.vx = Math.cos(a) * 80; d.vy = Math.abs(Math.sin(a)) * 120;
      d.rot = 0; d.rotSpeed = (Math.random() - 0.5) * 8;
      d.life = d.maxLife = 0.6;
      this.debris.push(d);
    }
    block.mesh.material.dispose();
    this.scene.remove(block.mesh);
  }

  _makeDebris() {
    const geo = new THREE.PlaneGeometry(6, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);
    return { mesh };
  }

  _reapDebris() {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      if (this.debris[i].life <= 0) {
        const [d] = this.debris.splice(i, 1);
        d.mesh.visible = false;
        this.debrisPool.push(d);
      }
    }
  }

  _checkWaveEnd() {
    if (this.blocks.length === 0) {
      this.addScore(100);
      this.wave += 1;
      this._buildCastle();
    } else if (this.shotsLeft <= 0) {
      this.loseLife();
      if (!this.isGameOver) this._buildCastle();
    }
  }
}

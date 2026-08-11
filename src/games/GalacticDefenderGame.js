import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const PLAYER_SPEED = 340;
const BULLET_SPEED = 500;
const FIRE_COOLDOWN = 0.18;
const ENEMY_SPAWN_START = 1.1;

/**
 * Game 13 — Galactic Defender, painted as a deep-space nebula vista:
 * a rich purple/blue/ember gas-cloud backdrop, a metallic gunship, and
 * colorful crystalline drone enemies. Vertical-scroll shooter — dodge
 * and clear waves of drones as they drift down out of the nebula.
 */
export class GalacticDefenderGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this._initLighting();
    this._buildNebulaBackdrop();
    this._buildShip();

    this.bullets = [];
    this.bulletPool = [];
    this.enemies = [];
    this.enemyGeo = new THREE.OctahedronGeometry(16, 0);
    this.spawnTimer = 0;
    this.spawnInterval = ENEMY_SPAWN_START;
    this.difficultyTimer = 0;

    this.setScore(0);
    this.lives = 3;
    this._emitLives();
  }

  onKeyDown(code) {
    if (code === 'Space') this._tryFire();
  }

  update(dt) {
    if (this.isGameOver) return;

    this.ship.vx = (this.isKeyDown('ArrowRight') || this.isKeyDown('KeyD') ? 1 : 0) - (this.isKeyDown('ArrowLeft') || this.isKeyDown('KeyA') ? 1 : 0);
    this.ship.x += this.ship.vx * PLAYER_SPEED * dt;
    if (this.isKeyDown('ArrowUp') || this.isKeyDown('KeyW')) this.ship.y += PLAYER_SPEED * dt;
    if (this.isKeyDown('ArrowDown') || this.isKeyDown('KeyS')) this.ship.y -= PLAYER_SPEED * dt;
    this.ship.x = Math.min(this.width - 20, Math.max(20, this.ship.x));
    this.ship.y = Math.min(this.height * 0.6, Math.max(20, this.ship.y));
    if (this.isKeyDown('Space')) this._tryFire();
    this.fireTimer = Math.max(0, (this.fireTimer || 0) - dt);

    this.spawnTimer += dt;
    this.difficultyTimer += dt;
    this.spawnInterval = Math.max(0.35, ENEMY_SPAWN_START - this.difficultyTimer * 0.01);
    if (this.spawnTimer > this.spawnInterval) { this.spawnTimer = 0; this._spawnEnemy(); }

    this._updateBullets(dt);
    this._updateEnemies(dt);
    this._checkCollisions();
  }

  render() {
    this.shipMesh.position.set(this.ship.x, this.ship.y, 0);
    this.shipMesh.rotation.z = -(this.ship.vx || 0) * 0.35; // bank into the strafe direction
    this.bullets.forEach((b) => { b.mesh.position.set(b.x, b.y, 0); b.mesh.visible = true; });
    this.enemies.forEach((e) => {
      e.mesh.position.set(e.x, e.y, 0);
      e.mesh.rotation.x += 0.02; e.mesh.rotation.y += 0.03;
    });
    super.render();
  }

  // ======================================================================
  _initLighting() {
    this.scene.add(new THREE.AmbientLight(0x6a5a8a, 0.9));
    const key = new THREE.PointLight(0xff9a5a, 40, this.width * 1.4, 2);
    key.position.set(this.width * 0.3, this.height * 0.8, 140);
    this.scene.add(key);
    const rim = new THREE.PointLight(0x6a8aff, 30, this.width * 1.4, 2);
    rim.position.set(this.width * 0.8, this.height * 0.3, 140);
    this.scene.add(rim);
  }

  _buildNebulaBackdrop() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0a0716';
    ctx.fillRect(0, 0, size, size);
    const blobs = [
      { x: 0.3, y: 0.7, r: 0.5, c: 'rgba(120, 70, 160, 0.55)' },
      { x: 0.7, y: 0.3, r: 0.45, c: 'rgba(70, 90, 170, 0.5)' },
      { x: 0.6, y: 0.75, r: 0.35, c: 'rgba(200, 110, 70, 0.35)' },
      { x: 0.2, y: 0.2, r: 0.3, c: 'rgba(90, 160, 150, 0.3)' },
    ];
    blobs.forEach(({ x, y, r, c }) => {
      const grad = ctx.createRadialGradient(x * size, y * size, 0, x * size, y * size, r * size);
      grad.addColorStop(0, c);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    });
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.6})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 1, 1);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), new THREE.MeshBasicMaterial({ map: texture }));
    backdrop.position.set(this.width / 2, this.height / 2, -20);
    this.scene.add(backdrop);
  }

  _buildShip() {
    const shape = new THREE.Shape();
    shape.moveTo(0, 22); shape.lineTo(-16, -16); shape.lineTo(0, -6); shape.lineTo(16, -16); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 6, bevelEnabled: true, bevelSize: 1.5, bevelThickness: 1.5, bevelSegments: 2 });
    geo.center();
    const mat = new THREE.MeshStandardMaterial({ color: 0xc9d0da, metalness: 0.7, roughness: 0.3, emissive: 0x2a4a8a, emissiveIntensity: 0.15 });
    this.shipMesh = new THREE.Mesh(geo, mat);
    this.scene.add(this.shipMesh);
    this.ship = { x: this.width / 2, y: 70 };

    const engineGeo = new THREE.CircleGeometry(6, 12);
    const engineMat = new THREE.MeshBasicMaterial({ color: 0x7fd4ff, toneMapped: false });
    const engine = new THREE.Mesh(engineGeo, engineMat);
    engine.position.set(0, -14, -3);
    this.shipMesh.add(engine);
  }

  _tryFire() {
    if (this.fireTimer > 0) return;
    this.fireTimer = FIRE_COOLDOWN;
    const b = this.bulletPool.pop() || this._makeBullet();
    b.x = this.ship.x; b.y = this.ship.y + 20;
    this.bullets.push(b);
  }

  _makeBullet() {
    const geo = new THREE.CapsuleGeometry(2, 10, 4, 8);
    const mat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = Math.PI / 2;
    this.scene.add(mesh);
    return { mesh };
  }

  _spawnEnemy() {
    const colors = [0xd9704f, 0x4fb4d9, 0xd94fd9, 0x8fd94f];
    const color = colors[Math.floor(Math.random() * colors.length)];
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.2 });
    const mesh = new THREE.Mesh(this.enemyGeo, mat);
    this.scene.add(mesh);
    const x = 30 + Math.random() * (this.width - 60);
    this.enemies.push({ x, y: this.height + 20, vy: -(60 + Math.random() * 40), phase: Math.random() * Math.PI * 2, mesh });
  }

  _updateBullets(dt) {
    this.bullets.forEach((b) => { b.y += BULLET_SPEED * dt; });
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      if (this.bullets[i].y > this.height + 20) {
        const [b] = this.bullets.splice(i, 1);
        b.mesh.visible = false;
        this.bulletPool.push(b);
      }
    }
  }

  _updateEnemies(dt) {
    this.enemies.forEach((e) => {
      e.y += e.vy * dt;
      e.x += Math.sin(this.elapsed * 2 + e.phase) * 40 * dt;
      if (e.y < -30) e.dead = true; // drifted off the bottom, unscored
    });
    this._reapDeadEnemies();
  }

  _checkCollisions() {
    for (const b of this.bullets) {
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(b.x - e.x, b.y - e.y) < 20) {
          e.dead = true;
          b.y = this.height + 999;
          this.addScore(15);
        }
      }
    }
    for (const e of this.enemies) {
      if (!e.dead && Math.hypot(this.ship.x - e.x, this.ship.y - e.y) < 26) {
        e.dead = true;
        this.loseLife();
      }
    }
    this._reapDeadEnemies();
  }

  /** Enemies all share `this.enemyGeo`, so only their per-instance material needs disposing. */
  _reapDeadEnemies() {
    this.enemies = this.enemies.filter((e) => {
      if (!e.dead) return true;
      e.mesh.material.dispose();
      this.scene.remove(e.mesh);
      return false;
    });
  }
}

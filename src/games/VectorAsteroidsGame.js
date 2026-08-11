import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BaseGame } from '../core/BaseGame.js';

const SHIP_TURN_SPEED = 3.6;
const SHIP_THRUST = 260;
const SHIP_DRAG = 0.988;
const SHIP_SIZE = 15;
const BULLET_SPEED = 480;
const BULLET_LIFE = 0.9;
const FIRE_COOLDOWN = 0.22;
const RESPAWN_INVULN = 2.2;
const STARTING_ASTEROIDS = 4;

const PHOSPHOR = 0x33ff6a; // single-color vector-scope green — the only color in this game

function wrap(v, max) {
  if (v < 0) return v + max;
  if (v > max) return v - max;
  return v;
}
function rand(min, max) { return min + Math.random() * (max - min); }

/**
 * Game 11 — Asteroids, rendered as a true monochrome vector CRT (the
 * original 1979 cabinet's own look): black tube, single green phosphor
 * line color for every entity, real bloom for the glow, scanline overlay
 * from the modal chrome (crtEffect flag below).
 */
export class VectorAsteroidsGame extends BaseGame {
  static crtEffect = true;

  init() {
    this.useOrthoWorld();
    this._initPostFX();

    this.shipLines = this._makeLineLoop([[SHIP_SIZE, 0], [-SHIP_SIZE * 0.7, SHIP_SIZE * 0.65], [-SHIP_SIZE * 0.4, 0], [-SHIP_SIZE * 0.7, -SHIP_SIZE * 0.65]]);
    this.scene.add(this.shipLines);
    this.thrustLines = this._makeLineLoop([[-SHIP_SIZE * 0.4, 0], [-SHIP_SIZE * 1.1, 0], [-SHIP_SIZE * 0.4, 0]]);
    this.thrustLines.visible = false;
    this.scene.add(this.thrustLines);

    this.ship = {
      x: this.width / 2, y: this.height / 2,
      vx: 0, vy: 0, angle: 0,
      radius: SHIP_SIZE * 0.55,
      invuln: RESPAWN_INVULN,
    };

    this.bullets = [];
    this.bulletPool = [];
    this.asteroids = [];
    this.particles = [];
    this.particlePool = [];
    this.fireTimer = 0;
    this.wave = 1;

    this._buildStarfield();

    this.setScore(0);
    this.lives = 3;
    this._emitLives();
    this._spawnWave(STARTING_ASTEROIDS);
  }

  onKeyDown(code) {
    if (code === 'Space' && !this.isGameOver) this._tryFire();
  }

  update(dt) {
    if (this.isGameOver) return;
    const ship = this.ship;
    if (ship.invuln > 0) ship.invuln -= dt;

    if (this.isKeyDown('ArrowLeft') || this.isKeyDown('KeyA')) ship.angle += SHIP_TURN_SPEED * dt;
    if (this.isKeyDown('ArrowRight') || this.isKeyDown('KeyD')) ship.angle -= SHIP_TURN_SPEED * dt;
    const thrusting = this.isKeyDown('ArrowUp') || this.isKeyDown('KeyW');
    if (thrusting) {
      ship.vx += Math.cos(ship.angle) * SHIP_THRUST * dt;
      ship.vy += Math.sin(ship.angle) * SHIP_THRUST * dt;
    }
    if (this.isKeyDown('Space')) this._tryFire();

    ship.vx *= SHIP_DRAG;
    ship.vy *= SHIP_DRAG;
    ship.x = wrap(ship.x + ship.vx * dt, this.width);
    ship.y = wrap(ship.y + ship.vy * dt, this.height);
    this.fireTimer = Math.max(0, this.fireTimer - dt);

    this.bullets.forEach((b) => {
      b.x = wrap(b.x + b.vx * dt, this.width);
      b.y = wrap(b.y + b.vy * dt, this.height);
      b.life -= dt;
    });
    this._reap(this.bullets, this.bulletPool, (b) => b.life <= 0);

    this.asteroids.forEach((a) => {
      a.x = wrap(a.x + a.vx * dt, this.width);
      a.y = wrap(a.y + a.vy * dt, this.height);
      a.rot += a.rotSpeed * dt;
    });

    this.particles.forEach((p) => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; });
    this._reap(this.particles, this.particlePool, (p) => p.life <= 0);

    this._handleCollisions();

    if (this.asteroids.length === 0) {
      this.wave += 1;
      this._spawnWave(Math.min(STARTING_ASTEROIDS + this.wave, 10));
    }
  }

  render() {
    const ship = this.ship;
    const blink = ship.invuln > 0 && Math.floor(this.elapsed * 10) % 2 === 0;
    this.shipLines.visible = !this.isGameOver && !blink;
    this.thrustLines.visible = this.shipLines.visible && (this.isKeyDown('ArrowUp') || this.isKeyDown('KeyW'));
    this.shipLines.position.set(ship.x, ship.y, 0);
    this.shipLines.rotation.z = ship.angle;
    this.thrustLines.position.copy(this.shipLines.position);
    this.thrustLines.rotation.z = ship.angle;

    this.bullets.forEach((b) => { b.mesh.position.set(b.x, b.y, 0); b.mesh.visible = true; });
    this.asteroids.forEach((a) => {
      a.mesh.position.set(a.x, a.y, 0);
      a.mesh.rotation.z = a.rot;
      a.mesh.scale.setScalar(a.radius);
      a.mesh.visible = true;
    });
    this.particles.forEach((p) => {
      p.mesh.position.set(p.x, p.y, 0);
      p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
      p.mesh.visible = true;
    });

    if (this.composer) this.composer.render(); else super.render();
  }

  onResize(width, height) {
    super.onResize(width, height);
    if (this.composer) { this.composer.setSize(width, height); this.bloomPass?.setSize(width, height); }
  }

  destroy() {
    super.destroy();
    this.composer?.dispose();
  }

  // ======================================================================
  _initPostFX() {
    // init() re-runs on restart() — dispose any composer/render-targets from
    // a previous run before building a fresh one, or their GPU memory leaks.
    this.composer?.dispose();
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(this.width, this.height), 1.1, 0.6, 0.12);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  _makeLineLoop(points) {
    const pts = [...points, points[0]].map(([x, y]) => new THREE.Vector3(x, y, 0));
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: PHOSPHOR, toneMapped: false });
    return new THREE.Line(geo, mat);
  }

  _buildStarfield() {
    const COUNT = 60;
    const positions = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      positions[i * 3] = Math.random() * this.width;
      positions[i * 3 + 1] = Math.random() * this.height;
      positions[i * 3 + 2] = 0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: PHOSPHOR, size: 1.6, transparent: true, opacity: 0.35, sizeAttenuation: false });
    this.scene.add(new THREE.Points(geo, mat));
  }

  _tryFire() {
    if (this.fireTimer > 0) return;
    this.fireTimer = FIRE_COOLDOWN;
    const s = this.ship;
    const b = this._take(this.bulletPool, () => this._makeBulletEntity());
    b.x = s.x + Math.cos(s.angle) * SHIP_SIZE;
    b.y = s.y + Math.sin(s.angle) * SHIP_SIZE;
    b.vx = Math.cos(s.angle) * BULLET_SPEED + s.vx;
    b.vy = Math.sin(s.angle) * BULLET_SPEED + s.vy;
    b.life = BULLET_LIFE;
    this.bullets.push(b);
  }

  _makeBulletEntity() {
    const geo = new THREE.CircleGeometry(2.4, 8);
    const mat = new THREE.MeshBasicMaterial({ color: PHOSPHOR, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);
    return { mesh };
  }

  _spawnWave(count) {
    for (let i = 0; i < count; i++) {
      let x, y;
      do {
        x = rand(0, this.width);
        y = rand(0, this.height);
      } while (Math.hypot(x - this.ship.x, y - this.ship.y) < 140);
      this.asteroids.push(this._makeAsteroid(x, y, 3));
    }
  }

  _makeAsteroid(x, y, tier) {
    const radius = tier === 3 ? 40 : tier === 2 ? 23 : 12;
    const speed = rand(20, 55) * (4 - tier) * 0.4 + 20;
    const angle = rand(0, Math.PI * 2);
    const points = 8 + Math.floor(rand(0, 4));
    const shapePts = Array.from({ length: points }, (_, i) => {
      const a = (i / points) * Math.PI * 2;
      const r = 0.75 + rand(0, 0.35);
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    const mesh = this._makeLineLoop(shapePts);
    this.scene.add(mesh);
    return {
      x, y, radius, tier, mesh,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      rot: 0,
      rotSpeed: rand(-1, 1),
    };
  }

  _handleCollisions() {
    for (const bullet of this.bullets) {
      for (const asteroid of this.asteroids) {
        if (bullet.life <= 0) continue;
        if (Math.hypot(bullet.x - asteroid.x, bullet.y - asteroid.y) < asteroid.radius) {
          bullet.life = 0;
          this._destroyAsteroid(asteroid);
          break;
        }
      }
    }
    this._reap(this.bullets, this.bulletPool, (b) => b.life <= 0);

    if (this.ship.invuln <= 0) {
      for (const asteroid of this.asteroids) {
        if (Math.hypot(this.ship.x - asteroid.x, this.ship.y - asteroid.y) < asteroid.radius + this.ship.radius) {
          this._shipHit();
          break;
        }
      }
    }
  }

  _destroyAsteroid(asteroid) {
    this.addScore(asteroid.tier === 3 ? 20 : asteroid.tier === 2 ? 50 : 100);
    this._explode(asteroid.x, asteroid.y);
    asteroid.mesh.geometry.dispose();
    asteroid.mesh.material.dispose();
    this.scene.remove(asteroid.mesh);
    this.asteroids = this.asteroids.filter((a) => a !== asteroid);
    if (asteroid.tier > 1) {
      for (let i = 0; i < 2; i++) this.asteroids.push(this._makeAsteroid(asteroid.x, asteroid.y, asteroid.tier - 1));
    }
  }

  _shipHit() {
    this._explode(this.ship.x, this.ship.y);
    this.loseLife();
    if (!this.isGameOver) {
      this.ship.x = this.width / 2;
      this.ship.y = this.height / 2;
      this.ship.vx = 0;
      this.ship.vy = 0;
      this.ship.invuln = RESPAWN_INVULN;
    }
  }

  _explode(x, y) {
    for (let i = 0; i < 14; i++) {
      const a = rand(0, Math.PI * 2);
      const speed = rand(40, 140);
      const p = this._take(this.particlePool, () => this._makeParticleEntity());
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * speed; p.vy = Math.sin(a) * speed;
      p.life = p.maxLife = 0.5;
      this.particles.push(p);
    }
  }

  _makeParticleEntity() {
    const geo = new THREE.CircleGeometry(1.6, 6);
    const mat = new THREE.MeshBasicMaterial({ color: PHOSPHOR, transparent: true, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);
    return { mesh };
  }

  // Generic pooled-entity helpers so short-lived bullets/particles don't
  // constantly allocate/dispose WebGL geometry — they're hidden and recycled.
  _take(pool, factory) {
    const entity = pool.pop() || factory();
    return entity;
  }
  _reap(active, pool, isDead) {
    for (let i = active.length - 1; i >= 0; i--) {
      if (isDead(active[i])) {
        const [entity] = active.splice(i, 1);
        entity.mesh.visible = false;
        pool.push(entity);
      }
    }
  }
}

import { BaseGame } from '../core/BaseGame.js';

const SHIP_TURN_SPEED = 3.6;       // rad/s
const SHIP_THRUST = 220;           // px/s^2
const SHIP_DRAG = 0.988;
const BULLET_SPEED = 480;
const BULLET_LIFE = 0.9;
const FIRE_COOLDOWN = 0.22;
const RESPAWN_INVULN = 2.2;
const STARTING_ASTEROIDS = 4;

function wrap(v, max) {
  if (v < 0) return v + max;
  if (v > max) return v - max;
  return v;
}

class Vec {
  static rand(min, max) { return min + Math.random() * (max - min); }
}

/**
 * Game 11 — Vector Asteroids
 * Classic thrust-and-turn vector shooter: rotate/thrust ship, shoot &
 * split asteroids, wraparound playfield, lives + respawn invulnerability.
 */
export class VectorAsteroidsGame extends BaseGame {
  init() {
    this.ship = {
      x: this.width / 2, y: this.height / 2,
      vx: 0, vy: 0, angle: -Math.PI / 2,
      radius: 11,
      invuln: RESPAWN_INVULN,
    };
    this.bullets = [];
    this.asteroids = [];
    this.particles = [];
    this.fireTimer = 0;
    this.wave = 1;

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

    // --- input / ship physics -----------------------------------------
    if (this.isKeyDown('ArrowLeft') || this.isKeyDown('KeyA')) ship.angle -= SHIP_TURN_SPEED * dt;
    if (this.isKeyDown('ArrowRight') || this.isKeyDown('KeyD')) ship.angle += SHIP_TURN_SPEED * dt;
    const thrusting = this.isKeyDown('ArrowUp') || this.isKeyDown('KeyW');
    if (thrusting) {
      ship.vx += Math.cos(ship.angle) * SHIP_THRUST * dt;
      ship.vy += Math.sin(ship.angle) * SHIP_THRUST * dt;
      this._emitThrustParticle();
    }
    if (this.isKeyDown('Space')) this._tryFire();

    ship.vx *= SHIP_DRAG;
    ship.vy *= SHIP_DRAG;
    ship.x = wrap(ship.x + ship.vx * dt, this.width);
    ship.y = wrap(ship.y + ship.vy * dt, this.height);
    this.fireTimer = Math.max(0, this.fireTimer - dt);

    // --- bullets ---------------------------------------------------------
    this.bullets.forEach((b) => {
      b.x = wrap(b.x + b.vx * dt, this.width);
      b.y = wrap(b.y + b.vy * dt, this.height);
      b.life -= dt;
    });
    this.bullets = this.bullets.filter((b) => b.life > 0);

    // --- asteroids ---------------------------------------------------------
    this.asteroids.forEach((a) => {
      a.x = wrap(a.x + a.vx * dt, this.width);
      a.y = wrap(a.y + a.vy * dt, this.height);
      a.rot += a.rotSpeed * dt;
    });

    // --- particles ---------------------------------------------------------
    this.particles.forEach((p) => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; });
    this.particles = this.particles.filter((p) => p.life > 0);

    this._handleCollisions();

    if (this.asteroids.length === 0) {
      this.wave += 1;
      this._spawnWave(Math.min(STARTING_ASTEROIDS + this.wave, 10));
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.fillStyle = '#040311';
    ctx.fillRect(0, 0, this.width, this.height);

    // starfield backdrop (deterministic-ish twinkle via time)
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 40; i++) {
      const sx = (i * 97 % this.width);
      const sy = (i * 53 % this.height);
      ctx.globalAlpha = 0.15 + 0.15 * Math.sin(this.elapsed * 2 + i);
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;

    // particles
    this.particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 2, 2);
    });
    ctx.globalAlpha = 1;

    // bullets
    ctx.fillStyle = '#ffe14d';
    ctx.shadowColor = '#ffe14d';
    ctx.shadowBlur = 8;
    this.bullets.forEach((b) => {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.shadowBlur = 0;

    // asteroids
    ctx.strokeStyle = '#9d4bff';
    ctx.shadowColor = '#9d4bff';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 2;
    this.asteroids.forEach((a) => {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);
      ctx.beginPath();
      a.shape.forEach(([px, py], i) => {
        const x = px * a.radius, y = py * a.radius;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    });
    ctx.shadowBlur = 0;

    // ship
    if (!this.isGameOver) {
      const s = this.ship;
      const blink = s.invuln > 0 && Math.floor(this.elapsed * 10) % 2 === 0;
      if (!blink) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.strokeStyle = '#00f6ff';
        ctx.shadowColor = '#00f6ff';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-10, 9);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-10, -9);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
        ctx.shadowBlur = 0;
      }
    }

    if (this.isGameOver) this._drawGameOver();
  }

  // ======================================================================
  _tryFire() {
    if (this.fireTimer > 0) return;
    this.fireTimer = FIRE_COOLDOWN;
    const s = this.ship;
    this.bullets.push({
      x: s.x + Math.cos(s.angle) * 14,
      y: s.y + Math.sin(s.angle) * 14,
      vx: Math.cos(s.angle) * BULLET_SPEED + s.vx,
      vy: Math.sin(s.angle) * BULLET_SPEED + s.vy,
      life: BULLET_LIFE,
    });
  }

  _emitThrustParticle() {
    const s = this.ship;
    this.particles.push({
      x: s.x - Math.cos(s.angle) * 10,
      y: s.y - Math.sin(s.angle) * 10,
      vx: -Math.cos(s.angle) * 60 + Vec.rand(-20, 20),
      vy: -Math.sin(s.angle) * 60 + Vec.rand(-20, 20),
      color: '#ff8a2b',
      life: 0.25,
      maxLife: 0.25,
    });
  }

  _spawnWave(count) {
    for (let i = 0; i < count; i++) {
      let x, y;
      do {
        x = Vec.rand(0, this.width);
        y = Vec.rand(0, this.height);
      } while (Math.hypot(x - this.ship.x, y - this.ship.y) < 120);
      this.asteroids.push(this._makeAsteroid(x, y, 3));
    }
  }

  _makeAsteroid(x, y, tier) {
    const radius = tier === 3 ? 38 : tier === 2 ? 22 : 12;
    const speed = Vec.rand(20, 55) * (4 - tier) * 0.4 + 20;
    const angle = Vec.rand(0, Math.PI * 2);
    const points = 8 + Math.floor(Vec.rand(0, 4));
    const shape = Array.from({ length: points }, (_, i) => {
      const a = (i / points) * Math.PI * 2;
      const r = 0.75 + Vec.rand(0, 0.35);
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    return {
      x, y, radius, tier, shape,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      rot: 0,
      rotSpeed: Vec.rand(-1, 1),
    };
  }

  _handleCollisions() {
    // bullets vs asteroids
    for (const bullet of this.bullets) {
      for (const asteroid of this.asteroids) {
        if (bullet.life <= 0) continue;
        const dist = Math.hypot(bullet.x - asteroid.x, bullet.y - asteroid.y);
        if (dist < asteroid.radius) {
          bullet.life = 0;
          this._destroyAsteroid(asteroid);
          break;
        }
      }
    }
    this.bullets = this.bullets.filter((b) => b.life > 0);

    // ship vs asteroids
    if (this.ship.invuln <= 0) {
      for (const asteroid of this.asteroids) {
        const dist = Math.hypot(this.ship.x - asteroid.x, this.ship.y - asteroid.y);
        if (dist < asteroid.radius + this.ship.radius * 0.6) {
          this._shipHit();
          break;
        }
      }
    }
  }

  _destroyAsteroid(asteroid) {
    this.addScore(asteroid.tier === 3 ? 20 : asteroid.tier === 2 ? 50 : 100);
    this._explode(asteroid.x, asteroid.y, '#9d4bff');
    this.asteroids = this.asteroids.filter((a) => a !== asteroid);
    if (asteroid.tier > 1) {
      for (let i = 0; i < 2; i++) {
        const child = this._makeAsteroid(asteroid.x, asteroid.y, asteroid.tier - 1);
        this.asteroids.push(child);
      }
    }
  }

  _shipHit() {
    this._explode(this.ship.x, this.ship.y, '#ff2bd6');
    this.loseLife();
    if (!this.isGameOver) {
      this.ship.x = this.width / 2;
      this.ship.y = this.height / 2;
      this.ship.vx = 0;
      this.ship.vy = 0;
      this.ship.invuln = RESPAWN_INVULN;
    }
  }

  _explode(x, y, color) {
    for (let i = 0; i < 14; i++) {
      const a = Vec.rand(0, Math.PI * 2);
      const speed = Vec.rand(40, 140);
      this.particles.push({
        x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        color, life: 0.5, maxLife: 0.5,
      });
    }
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
    ctx.fillText(`score ${this.score} · wave ${this.wave}`, this.width / 2, this.height / 2 + 20);
  }
}

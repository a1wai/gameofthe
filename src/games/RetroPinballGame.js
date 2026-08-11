import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const GRAVITY = 280;
const BALL_RADIUS = 8;
const WALL_BOUNCE = 0.65;
const FLIPPER_LEN = 60;
const FLIPPER_REST_ANGLE = 0.5;   // radians, resting (down) angle from horizontal
const FLIPPER_UP_ANGLE = -0.6;    // activated (up) angle
const FLIPPER_SPEED = 16;         // rad/s, how fast it swings

/**
 * Game 22 — Retro Pinball: a real wood-paneled cabinet table (matching
 * the hub's own material language), brass rails, colorful bumpers that
 * flash on contact, and a pair of flippers. Simplified arcade-style
 * flipper impulse physics rather than full rigid-body simulation.
 */
export class RetroPinballGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this._initLighting();
    this._buildTable();
    this._buildBumpers();
    this._buildFlippers();
    this._buildBall();

    this.setScore(0);
    this.lives = 3;
    this._emitLives();
  }

  onKeyDown(code) {
    if (code === 'ArrowLeft' || code === 'KeyZ') this.leftFlipper.active = true;
    if (code === 'ArrowRight' || code === 'KeyM' || code === 'Slash') this.rightFlipper.active = true;
    if (code === 'Space' && this.ball.resting) this._plunge();
  }

  onKeyUp(code) {
    if (code === 'ArrowLeft' || code === 'KeyZ') this.leftFlipper.active = false;
    if (code === 'ArrowRight' || code === 'KeyM' || code === 'Slash') this.rightFlipper.active = false;
  }

  update(dt) {
    if (this.isGameOver) return;
    this._updateFlipper(this.leftFlipper, dt);
    this._updateFlipper(this.rightFlipper, dt);
    if (!this.ball.resting) this._simulateBall(dt);

    this.bumpers.forEach((b) => { if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 3); });
  }

  render() {
    this.ballMesh.position.set(this.ball.x, this.ball.y, 0.5);
    [this.leftFlipper, this.rightFlipper].forEach((f) => {
      f.mesh.position.set(f.x, f.y, 0.3);
      f.mesh.rotation.z = f.side * f.angle;
    });
    this.bumpers.forEach((b) => {
      const t = b.flash;
      b.mesh.material.emissiveIntensity = 0.3 + t * 1.2;
    });
    super.render();
  }

  // ======================================================================
  _initLighting() {
    this.scene.add(new THREE.AmbientLight(0xcaa876, 1.2));
    this.scene.add(new THREE.HemisphereLight(0xcaa876, 0x2a1c10, 0.55));
    const lamp = new THREE.PointLight(0xffdca0, 26, this.width * 1.2, 2);
    lamp.position.set(this.width / 2, this.height * 0.7, 200);
    this.scene.add(lamp);
  }

  _buildTable() {
    const woodTex = this._createWoodTexture();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.7 }));
    bg.position.set(this.width / 2, this.height / 2, -1);
    this.scene.add(bg);

    const railMat = new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.35, metalness: 0.8 });
    const thickness = 10;
    const rails = [
      { w: this.width, h: thickness, x: this.width / 2, y: this.height - thickness / 2 },
      { w: thickness, h: this.height, x: thickness / 2, y: this.height / 2 },
      { w: thickness, h: this.height, x: this.width - thickness / 2, y: this.height / 2 },
    ];
    this.walls = rails.map(({ w, h, x, y }) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 14), railMat);
      mesh.position.set(x, y, 0);
      this.scene.add(mesh);
      return { x, y, w, h };
    });
  }

  _createWoodTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#5c3a20';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(40, 22, 10, 0.4)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 11 + Math.random() * 4);
      ctx.lineTo(size, i * 11 + Math.random() * 4);
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 3);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  _buildBumpers() {
    const colors = [0xd94f3d, 0x4fb4d9, 0xd9c14f];
    const positions = [
      [this.width * 0.35, this.height * 0.72],
      [this.width * 0.65, this.height * 0.72],
      [this.width * 0.5, this.height * 0.55],
    ];
    const geo = new THREE.CylinderGeometry(16, 16, 12, 16);
    geo.rotateX(Math.PI / 2);
    this.bumpers = positions.map(([x, y], i) => {
      const color = colors[i % colors.length];
      const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3, roughness: 0.4 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, 0.2);
      this.scene.add(mesh);
      return { x, y, radius: 16, mesh, flash: 0 };
    });
  }

  _buildFlippers() {
    const flipperGeo = new THREE.BoxGeometry(FLIPPER_LEN, 12, 10);
    flipperGeo.translate(FLIPPER_LEN / 2, 0, 0);
    const flipperMat = new THREE.MeshStandardMaterial({ color: 0xd94f3d, roughness: 0.4 });

    this.leftFlipper = {
      side: 1, x: this.width * 0.38, y: this.height * 0.14,
      angle: FLIPPER_REST_ANGLE, active: false,
      mesh: new THREE.Mesh(flipperGeo, flipperMat),
    };
    this.rightFlipper = {
      side: -1, x: this.width * 0.62, y: this.height * 0.14,
      angle: FLIPPER_REST_ANGLE, active: false,
      mesh: new THREE.Mesh(flipperGeo.clone(), flipperMat),
    };
    this.rightFlipper.mesh.scale.x = -1;
    this.scene.add(this.leftFlipper.mesh, this.rightFlipper.mesh);
  }

  _buildBall() {
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 14, 14),
      new THREE.MeshStandardMaterial({ color: 0xe8e8e8, metalness: 0.6, roughness: 0.3 })
    );
    this.scene.add(this.ballMesh);
    this._resetBall();
  }

  _resetBall() {
    this.ball = { x: this.width - 20, y: 40, vx: 0, vy: 0, resting: true };
  }

  _plunge() {
    this.ball.resting = false;
    this.ball.vy = 520 + Math.random() * 60;
    this.ball.vx = -20 - Math.random() * 20;
  }

  _updateFlipper(f, dt) {
    const target = f.active ? FLIPPER_UP_ANGLE : FLIPPER_REST_ANGLE;
    const delta = FLIPPER_SPEED * dt;
    if (f.angle < target) f.angle = Math.min(target, f.angle + delta);
    else if (f.angle > target) f.angle = Math.max(target, f.angle - delta);
  }

  _simulateBall(dt) {
    const b = this.ball;
    b.vy -= GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // perimeter walls (inner faces, accounting for rail thickness)
    if (b.x - BALL_RADIUS < 12) { b.x = 12 + BALL_RADIUS; b.vx = Math.abs(b.vx) * WALL_BOUNCE; }
    if (b.x + BALL_RADIUS > this.width - 12) { b.x = this.width - 12 - BALL_RADIUS; b.vx = -Math.abs(b.vx) * WALL_BOUNCE; }
    if (b.y + BALL_RADIUS > this.height - 12) { b.y = this.height - 12 - BALL_RADIUS; b.vy = -Math.abs(b.vy) * WALL_BOUNCE; }

    // bumpers
    for (const bump of this.bumpers) {
      const dx = b.x - bump.x, dy = b.y - bump.y;
      const dist = Math.hypot(dx, dy);
      const minDist = bump.radius + BALL_RADIUS;
      if (dist < minDist && dist > 0.001) {
        const nx = dx / dist, ny = dy / dist;
        b.x = bump.x + nx * minDist;
        b.y = bump.y + ny * minDist;
        const speed = Math.max(220, Math.hypot(b.vx, b.vy));
        b.vx = nx * speed;
        b.vy = ny * speed;
        bump.flash = 1;
        this.addScore(10);
      }
    }

    // Flippers — simplified: an active flipper within reach of the ball
    // imparts a strong outward+upward kick, rather than exact rigid-body
    // contact physics against the swinging paddle shape.
    [this.leftFlipper, this.rightFlipper].forEach((f) => {
      const dist = Math.hypot(b.x - f.x, b.y - f.y);
      if (f.active && dist < FLIPPER_LEN + BALL_RADIUS && b.y < f.y + 40) {
        b.vx = f.side * (260 + Math.random() * 60);
        b.vy = 380 + Math.random() * 80;
      }
    });

    // drain
    if (b.y < -20) {
      this.loseLife();
      if (!this.isGameOver) this._resetBall();
    }
  }
}

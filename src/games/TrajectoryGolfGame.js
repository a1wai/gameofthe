import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const GRAVITY = 420;
const GROUND_FRICTION = 3.2;
const MAX_POWER = 620;
const CHARGE_RATE = 620; // power units per second while charging
const HOLE_RADIUS = 16;
const BALL_RADIUS = 7;

// Ground surface sits GROUND_BASE above world y=0 (the camera's bottom
// edge) so there's always a visible band of dirt beneath the playable
// surface — a flat, all-zero course would otherwise sit exactly on the
// bottom pixel row with nothing rendered under it.
const GROUND_BASE = 90;

// Each hole: tee position, hole position, and ground height samples (added
// to GROUND_BASE) used to piecewise-interpolate elevation across the course.
const HOLES = [
  { tee: 0.08, hole: 0.85, heights: [0, 0, 0, 0, 0] },
  { tee: 0.08, hole: 0.8, heights: [0, 60, 90, 40, 0] },
  { tee: 0.06, hole: 0.9, heights: [0, 20, 10, 70, 20] },
];

/**
 * Game 23 — Trajectory Golf, a bright side-view mini-golf course: green
 * rolling terrain, blue sky, a flag at the pin. Charge your power, set
 * your angle, and land it in the cup in as few strokes as possible.
 */
export class TrajectoryGolfGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this.holeIndex = 0;
    this.strokes = 0;
    this.angle = 45;
    this.power = 0;
    this.charging = false;
    this.setScore(0);
    this.lives = 0; // stroke-count game, not a lives game

    this._buildSky();
    this._buildBallAndFlag();
    this._buildPowerBar();
    this._loadHole(this.holeIndex);
  }

  onKeyDown(code) {
    if (code === 'Space' && this.ball.resting) this.charging = true;
  }

  onKeyUp(code) {
    if (code === 'Space' && this.charging) this._fire();
  }

  update(dt) {
    if (this.isGameOver) return;

    if (this.ball.resting) {
      if (this.isKeyDown('ArrowUp')) this.angle = Math.min(80, this.angle + 60 * dt);
      if (this.isKeyDown('ArrowDown')) this.angle = Math.max(5, this.angle - 60 * dt);
      if (this.charging) this.power = Math.min(MAX_POWER, this.power + CHARGE_RATE * dt);
    } else {
      this._simulateBall(dt);
    }
  }

  render() {
    this.ballMesh.position.set(this.ball.x, this.ball.y + BALL_RADIUS, 1);
    const rad = (this.angle * Math.PI) / 180;
    this.aimLine.position.set(this.ball.x, this._groundY(this.ball.x) + BALL_RADIUS, 1);
    this.aimLine.rotation.z = rad;
    this.aimLine.visible = this.ball.resting;
    this.powerBarFill.scale.x = this.power / MAX_POWER;
    this.powerBarGroup.visible = this.charging;
    super.render();
  }

  // ======================================================================
  _buildSky() {
    const canvas = document.createElement('canvas');
    canvas.width = 4; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#7ec8e3');
    grad.addColorStop(1, '#cdeaf0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), new THREE.MeshBasicMaterial({ map: tex }));
    sky.position.set(this.width / 2, this.height / 2, -10);
    this.scene.add(sky);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1));
  }

  _buildBallAndFlag() {
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })
    );
    this.scene.add(this.ballMesh);

    this.flagPole = new THREE.Mesh(new THREE.PlaneGeometry(2, 60), new THREE.MeshBasicMaterial({ color: 0x8a6a42 }));
    this.scene.add(this.flagPole);
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(20, 14), new THREE.MeshBasicMaterial({ color: 0xd9503c }));
    this.flag.position.x = 10;
    this.flagPole.add(this.flag);

    const aimGeo = new THREE.PlaneGeometry(40, 2);
    aimGeo.translate(20, 0, 0);
    this.aimLine = new THREE.Mesh(aimGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
    this.scene.add(this.aimLine);
  }

  _buildPowerBar() {
    this.powerBarGroup = new THREE.Group();
    this.powerBarGroup.position.set(this.width / 2, this.height - 24, 2);
    this.scene.add(this.powerBarGroup);
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(140, 10), new THREE.MeshBasicMaterial({ color: 0x203018 }));
    this.powerBarGroup.add(bg);
    const fillGeo = new THREE.PlaneGeometry(136, 6);
    fillGeo.translate(68, 0, 0.1);
    this.powerBarFill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: 0xffd24f }));
    this.powerBarFill.position.x = -68;
    this.powerBarGroup.add(this.powerBarFill);
  }

  _loadHole(index) {
    this._clearTerrain();
    const data = HOLES[index % HOLES.length];
    this.heights = data.heights;
    this.teeX = this.width * data.tee;
    this.holeX = this.width * data.hole;
    this.strokes = 0;

    this._buildTerrainMesh();
    this.flagPole.position.set(this.holeX, this._groundY(this.holeX), 0.5);

    this.ball = { x: this.teeX, y: this._groundY(this.teeX), vx: 0, vy: 0, resting: true };
    this.angle = 45;
    this.power = 0;
  }

  _groundY(x) {
    const t = Math.max(0, Math.min(1, x / this.width)) * (this.heights.length - 1);
    const i = Math.min(this.heights.length - 2, Math.floor(t));
    const f = t - i;
    return GROUND_BASE + this.heights[i] * (1 - f) + this.heights[i + 1] * f;
  }

  _buildTerrainMesh() {
    // Close the ground profile down to the visible bottom edge (world
    // y=0) so the dirt band is never a zero-area sliver, even on a flat
    // (all-zero heights) hole.
    const DIRT_DEPTH = 0;
    const segments = 40;
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const x = (i / segments) * this.width;
      pts.push(new THREE.Vector2(x, this._groundY(x)));
    }
    pts.push(new THREE.Vector2(this.width, DIRT_DEPTH));
    pts.push(new THREE.Vector2(0, DIRT_DEPTH));
    const shape = new THREE.Shape(pts);
    const geo = new THREE.ShapeGeometry(shape);
    // ShapeGeometry's winding depends on point order — DoubleSide keeps the
    // terrain visible regardless of which way earcut wound the triangles.
    this.terrainMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x5fae4f, roughness: 0.9, side: THREE.DoubleSide }));
    this.terrainMesh.position.z = -0.2;
    this.scene.add(this.terrainMesh);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x2a5a2a, 0.6));
  }

  _clearTerrain() {
    if (!this.terrainMesh) return;
    this.terrainMesh.geometry.dispose();
    this.terrainMesh.material.dispose();
    this.scene.remove(this.terrainMesh);
    this.terrainMesh = null;
  }

  _fire() {
    this.charging = false;
    const rad = (this.angle * Math.PI) / 180;
    this.ball.vx = Math.cos(rad) * this.power;
    this.ball.vy = Math.sin(rad) * this.power;
    this.ball.resting = false;
    this.power = 0;
    this.strokes += 1;
  }

  _simulateBall(dt) {
    const b = this.ball;
    b.vy -= GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.x = Math.min(this.width, Math.max(0, b.x));

    const ground = this._groundY(b.x);
    if (b.y <= ground) {
      b.y = ground;
      if (Math.abs(b.vy) > 40) {
        b.vy = -b.vy * 0.45; // bounce
      } else {
        b.vy = 0;
        b.vx *= 1 - Math.min(1, GROUND_FRICTION * dt);
        if (Math.abs(b.vx) < 4) b.vx = 0;
      }
    }

    if (Math.abs(b.x - this.holeX) < HOLE_RADIUS && Math.abs(b.vx) < 60 && Math.abs(b.vy) < 60 && Math.abs(ground - this._groundY(this.holeX)) < 4) {
      this._sink();
      return;
    }

    if (b.vx === 0 && b.vy === 0) b.resting = true;
  }

  _sink() {
    this.addScore(Math.max(10, 100 - this.strokes * 20));
    if (this.holeIndex >= HOLES.length - 1) {
      this.gameOver();
      return;
    }
    this.holeIndex += 1;
    this._loadHole(this.holeIndex);
  }
}

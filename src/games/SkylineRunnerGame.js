import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const GRAVITY = 1400;
const JUMP_VELOCITY = 560;
const GROUND_Y = 80;
const START_SPEED = 260;
const FALL_DEATH_Y = -80;

/**
 * Game 31 — Skyline Runner: a warm sunset-gradient skyline endless
 * runner. Silhouette rooftops scroll past below a photographic
 * orange/pink/purple sky; jump the gaps between buildings before the
 * pace outruns you.
 */
export class SkylineRunnerGame extends BaseGame {
  init() {
    this.useOrthoWorld();

    this.playerX = this.width * 0.22;
    this.playerY = GROUND_Y;
    this.vy = 0;
    this.onGround = true;
    this.speed = START_SPEED;
    this.distance = 0;
    this.scrollX = 0;
    this.segments = [];
    this.nextSegX = 0;
    this.gapCooldown = 6;

    this._buildSky();
    this._buildSilhouetteSkyline();
    this._buildPlayer();
    this._buildGroundAssets();
    for (let i = 0; i < 30; i++) this._addSegment();

    this.setScore(0);
    this.lives = 0; // endless runner — one run, score is the distance
  }

  onKeyDown(code) {
    if ((code === 'Space' || code === 'ArrowUp' || code === 'KeyW') && this.onGround) this._jump();
  }

  update(dt) {
    if (this.isGameOver) return;

    this.speed = START_SPEED + this.distance * 0.02;
    this.distance += this.speed * dt;
    this.setScore(Math.floor(this.distance / 10));
    this.scrollX += this.speed * dt;

    this.vy -= GRAVITY * dt;
    this.playerY += this.vy * dt;

    const groundHere = this._groundHeightAt(this.playerX + this.scrollX);
    if (groundHere !== null && this.playerY <= groundHere) {
      this.playerY = groundHere;
      this.vy = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
      if (this.playerY < FALL_DEATH_Y) { this.gameOver(); return; }
    }

    this._recycleSegments();

    this.buildingsGroup.children.forEach((b) => {
      b.position.x -= this.speed * 0.3 * dt;
      if (b.position.x < -80) b.position.x += this.buildingsGroup.userData.span;
    });
  }

  render() {
    this.playerMesh.position.set(this.playerX, this.playerY + 14, 0.5);
    this.playerMesh.rotation.z = this.onGround ? 0 : Math.min(0.4, Math.max(-0.4, this.vy * 0.0006));
    this.segments.forEach((s) => { s.mesh.position.x = s.worldX - this.scrollX; });
    super.render();
  }

  // ======================================================================
  _buildSky() {
    const canvas = document.createElement('canvas');
    canvas.width = 4; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#2a1b4a');
    grad.addColorStop(0.45, '#a3406a');
    grad.addColorStop(0.75, '#e0703f');
    grad.addColorStop(1, '#f2b25c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), new THREE.MeshBasicMaterial({ map: tex }));
    sky.position.set(this.width / 2, this.height / 2, -10);
    this.scene.add(sky);

    const sun = new THREE.Mesh(new THREE.CircleGeometry(40, 32), new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false }));
    sun.position.set(this.width * 0.7, this.height * 0.65, -9);
    this.scene.add(sun);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1));
  }

  _buildSilhouetteSkyline() {
    this.buildingsGroup = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x1c1024 });
    let x = 0;
    while (x < this.width + 200) {
      const w = 40 + Math.random() * 60;
      const h = 60 + Math.random() * 160;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.set(x + w / 2, GROUND_Y + h / 2 - 4, -3);
      this.buildingsGroup.add(mesh);
      x += w + 6;
    }
    this.buildingsGroup.userData.span = x;
    this.scene.add(this.buildingsGroup);
  }

  _buildPlayer() {
    this.playerMesh = new THREE.Mesh(
      new THREE.BoxGeometry(20, 28, 14),
      new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xe0703f, emissiveIntensity: 0.3, roughness: 0.5 })
    );
    this.scene.add(this.playerMesh);
    this.scene.add(new THREE.HemisphereLight(0xffe0c0, 0x201028, 0.6));
  }

  _buildGroundAssets() {
    this.segGeo = new THREE.PlaneGeometry(40, 300);
    this.segMat = new THREE.MeshStandardMaterial({ color: 0x3a2a44, roughness: 0.9 });
  }

  _addSegment() {
    const isGap = this.gapCooldown <= 0 && this.nextSegX > 300 && Math.random() < 0.18;
    if (isGap) {
      this.gapCooldown = 4; // segments before another gap can appear
      this.nextSegX += 34; // gap width
      return;
    }
    this.gapCooldown -= 1;
    const mesh = new THREE.Mesh(this.segGeo, this.segMat);
    mesh.position.set(this.nextSegX - this.scrollX, GROUND_Y - 150, 0);
    this.scene.add(mesh);
    this.segments.push({ worldX: this.nextSegX, mesh });
    this.nextSegX += 40;
  }

  /** Ground height at a world-X, or null if it falls inside a gap. */
  _groundHeightAt(worldX) {
    const seg = this.segments.find((s) => worldX >= s.worldX - 20 && worldX < s.worldX + 20);
    return seg ? GROUND_Y : null;
  }

  _recycleSegments() {
    while (this.segments.length && this.segments[0].worldX - this.scrollX < -60) {
      const [s] = this.segments.splice(0, 1);
      this.scene.remove(s.mesh);
    }
    while (this.nextSegX - this.scrollX < this.width + 80) this._addSegment();
  }

  _jump() {
    this.vy = JUMP_VELOCITY;
    this.onGround = false;
  }
}

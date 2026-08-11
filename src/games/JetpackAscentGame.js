import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const GRAVITY = 620;
const THRUST = 1050;
const MAX_VY = 420;
const H_SPEED = 260;
const PIPE_GAP = 150;
const SCROLL_SPEED_START = 160;
const BRASS = 0xb8823f;
const COPPER = 0xd9784f;

/**
 * Game 34 — Jetpack Ascent: a steampunk sky climb. Brass-and-copper
 * pipework scrolls past against a cloudy dusk backdrop; hold thrust to
 * fight gravity and weave the gaps between the pipe clusters.
 */
export class JetpackAscentGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this._buildSky();
    this._buildPlayer();

    this.player = { x: this.width * 0.3, y: this.height / 2, vy: 0 };
    this.scrollX = 0;
    this.speed = SCROLL_SPEED_START;
    this.pipes = [];
    this.pipeGeo = new THREE.CylinderGeometry(18, 18, 400, 12);
    this.pipeGeo.rotateX(Math.PI / 2);
    this.nextPipeX = 400;
    this.thrusting = false;
    this.pipeBonus = 0;

    this.setScore(0);
    this.lives = 0; // endless flight — one run

    this.scene.add(new THREE.HemisphereLight(0xffdca0, 0x2a1c10, 0.7));
    this.scene.add(new THREE.AmbientLight(0xffdca0, 0.7));
  }

  onKeyDown(code) { if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') this.thrusting = true; }
  onKeyUp(code) { if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') this.thrusting = false; }
  onPointerDown() { this.thrusting = true; }
  onPointerUp() { this.thrusting = false; }

  update(dt) {
    if (this.isGameOver) return;

    this.speed = SCROLL_SPEED_START + this.scrollX * 0.02;
    this.scrollX += this.speed * dt;

    if (this.isKeyDown('ArrowLeft') || this.isKeyDown('KeyA')) this.player.x -= H_SPEED * dt;
    if (this.isKeyDown('ArrowRight') || this.isKeyDown('KeyD')) this.player.x += H_SPEED * dt;
    this.player.x = Math.min(this.width - 20, Math.max(20, this.player.x));

    this.player.vy += (this.thrusting ? THRUST : -GRAVITY) * dt;
    this.player.vy = Math.max(-MAX_VY, Math.min(MAX_VY, this.player.vy));
    this.player.y += this.player.vy * dt;

    if (this.player.y < 16 || this.player.y > this.height - 16) { this.gameOver(); return; }

    this._recyclePipes();
    this._checkPipeCollision();

    // Score is distance flown plus a one-time bonus per pipe cleared —
    // both combined here so neither overwrites the other frame to frame.
    this.setScore(Math.floor(this.scrollX / 10) + this.pipeBonus);
  }

  render() {
    this.playerMesh.position.set(this.player.x, this.player.y, 0.5);
    this.playerMesh.rotation.z = Math.min(0.4, Math.max(-0.4, -this.player.vy * 0.0007));
    this.flameMesh.visible = this.thrusting;
    this.flameMesh.scale.y = 0.8 + Math.sin(this.elapsed * 40) * 0.2;
    this.pipes.forEach((p) => {
      p.topMesh.position.x = p.worldX - this.scrollX;
      p.bottomMesh.position.x = p.worldX - this.scrollX;
    });
    super.render();
  }

  // ======================================================================
  _buildSky() {
    const canvas = document.createElement('canvas');
    canvas.width = 4; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#3a2c1c');
    grad.addColorStop(0.5, '#8a5c3a');
    grad.addColorStop(1, '#d9a468');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), new THREE.MeshBasicMaterial({ map: tex }));
    sky.position.set(this.width / 2, this.height / 2, -10);
    this.scene.add(sky);

    // soft cloud puffs
    for (let i = 0; i < 8; i++) {
      const cloud = new THREE.Mesh(new THREE.CircleGeometry(30 + Math.random() * 30, 16), new THREE.MeshBasicMaterial({ color: 0xf0d9b8, transparent: true, opacity: 0.25 }));
      cloud.position.set(Math.random() * this.width, Math.random() * this.height, -8);
      this.scene.add(cloud);
    }
  }

  _buildPlayer() {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(10, 14, 4, 8), new THREE.MeshStandardMaterial({ color: 0x3a2c1c, roughness: 0.6 }));
    group.add(body);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 20, 10), new THREE.MeshStandardMaterial({ color: BRASS, metalness: 0.7, roughness: 0.3 }));
    tank.position.set(-10, 0, 0);
    group.add(tank);
    this.flameMesh = new THREE.Mesh(new THREE.ConeGeometry(5, 16, 8), new THREE.MeshBasicMaterial({ color: COPPER, toneMapped: false }));
    this.flameMesh.position.set(-10, -18, 0);
    this.flameMesh.rotation.z = Math.PI;
    group.add(this.flameMesh);
    this.playerMesh = group;
    this.scene.add(group);
  }

  _addPipePair() {
    const gapCenter = 80 + Math.random() * (this.height - 160);
    const topMat = new THREE.MeshStandardMaterial({ color: BRASS, metalness: 0.6, roughness: 0.35 });
    const bottomMat = new THREE.MeshStandardMaterial({ color: COPPER, metalness: 0.6, roughness: 0.35 });

    const topMesh = new THREE.Mesh(this.pipeGeo, topMat);
    topMesh.position.set(this.nextPipeX - this.scrollX, gapCenter + PIPE_GAP / 2 + 200, 0);
    this.scene.add(topMesh);

    const bottomMesh = new THREE.Mesh(this.pipeGeo, bottomMat);
    bottomMesh.position.set(this.nextPipeX - this.scrollX, gapCenter - PIPE_GAP / 2 - 200, 0);
    this.scene.add(bottomMesh);

    this.pipes.push({ worldX: this.nextPipeX, gapCenter, topMesh, bottomMesh, scored: false });
    this.nextPipeX += 260 + Math.random() * 120;
  }

  _recyclePipes() {
    while (this.pipes.length && this.pipes[0].worldX - this.scrollX < -60) {
      const [p] = this.pipes.splice(0, 1);
      p.topMesh.material.dispose(); p.bottomMesh.material.dispose();
      this.scene.remove(p.topMesh); this.scene.remove(p.bottomMesh);
    }
    while (this.nextPipeX - this.scrollX < this.width + 150) this._addPipePair();
  }

  _checkPipeCollision() {
    for (const p of this.pipes) {
      const px = p.worldX - this.scrollX;
      if (Math.abs(this.player.x - px) < 30) {
        if (this.player.y > p.gapCenter + PIPE_GAP / 2 - 8 || this.player.y < p.gapCenter - PIPE_GAP / 2 + 8) {
          this.gameOver();
          return;
        }
        if (!p.scored) { p.scored = true; this.pipeBonus += 20; }
      }
    }
  }
}

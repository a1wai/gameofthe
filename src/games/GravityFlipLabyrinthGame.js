import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const GRAVITY = 1600;
const SCROLL_SPEED_START = 200;
const PLAYER_SIZE = 20;
const SPIKE_SIZE = 26;
const CRYSTAL_PURPLE = 0x8a6fd9;
const CRYSTAL_BLUE = 0x6fa8d9;

/**
 * Game 33 — Gravity Flip Labyrinth: a glowing bioluminescent crystal
 * cave. The corridor auto-scrolls; tap to flip which surface gravity
 * pulls you toward (floor or ceiling) and dodge the crystal spikes
 * jutting from whichever side you're not on.
 */
export class GravityFlipLabyrinthGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this._buildCave();
    this._buildPlayer();

    this.gravityDir = 1; // 1 = pulled toward floor, -1 = pulled toward ceiling
    this.player = { y: this.height / 2, vy: 0 };
    this.scrollX = 0;
    this.speed = SCROLL_SPEED_START;
    this.hazards = [];
    this.nextHazardX = 400;

    this.setScore(0);
    this.lives = 0; // endless dodger — one run

    this.scene.add(new THREE.HemisphereLight(0x6a5ad9, 0x120a1e, 0.7));
    this.scene.add(new THREE.AmbientLight(0x4a3a7a, 0.7));
  }

  onKeyDown(code) {
    if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown') this._flip();
  }

  onPointerDown() { this._flip(); }

  update(dt) {
    if (this.isGameOver) return;

    this.speed = SCROLL_SPEED_START + this.distanceScore() * 1.2;
    this.scrollX += this.speed * dt;
    this.setScore(Math.floor(this.scrollX / 10));

    this.player.vy += -this.gravityDir * GRAVITY * dt;
    this.player.y += this.player.vy * dt;

    const floorY = 40, ceilY = this.height - 40;
    if (this.player.y < floorY) { this.player.y = floorY; this.player.vy = 0; }
    if (this.player.y > ceilY) { this.player.y = ceilY; this.player.vy = 0; }

    this._recycleHazards();
    this._checkHazardCollision();
  }

  render() {
    this.playerMesh.position.set(this.width * 0.3, this.player.y, 0.5);
    this.hazards.forEach((h) => { h.mesh.position.x = h.worldX - this.scrollX; });
    super.render();
  }

  distanceScore() { return this.scrollX / 10; }

  // ======================================================================
  _buildCave() {
    this.scene.background = new THREE.Color(0x0c0820);
    this.scene.fog = new THREE.FogExp2(0x0c0820, 0.0025);

    const floorMat = new THREE.MeshStandardMaterial({ color: 0x2a1e4a, roughness: 0.9, emissive: CRYSTAL_PURPLE, emissiveIntensity: 0.08 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(this.width * 3, 40), floorMat);
    floor.position.set(this.width / 2, 20, -1);
    this.scene.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(this.width * 3, 40), floorMat);
    ceil.position.set(this.width / 2, this.height - 20, -1);
    this.scene.add(ceil);

    // Ambient background crystals for depth (decorative, non-colliding).
    this.hazardGeo = new THREE.ConeGeometry(SPIKE_SIZE * 0.4, SPIKE_SIZE, 5);
    for (let i = 0; i < 10; i++) {
      const color = Math.random() < 0.5 ? CRYSTAL_PURPLE : CRYSTAL_BLUE;
      const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.4, roughness: 0.3 });
      const mesh = new THREE.Mesh(this.hazardGeo, mat);
      mesh.position.set(Math.random() * this.width, Math.random() < 0.5 ? 10 : this.height - 10, -5);
      mesh.rotation.z = Math.random() < 0.5 ? 0 : Math.PI;
      mesh.scale.setScalar(1.5 + Math.random());
      this.scene.add(mesh);
    }
  }

  _buildPlayer() {
    const color = 0xdfe8ff;
    this.playerMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(PLAYER_SIZE * 0.6, 0),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.2 })
    );
    this.scene.add(this.playerMesh);
  }

  _addHazard() {
    const onFloor = Math.random() < 0.5;
    const color = Math.random() < 0.5 ? CRYSTAL_PURPLE : CRYSTAL_BLUE;
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.25 });
    const mesh = new THREE.Mesh(this.hazardGeo, mat);
    const y = onFloor ? 40 + SPIKE_SIZE / 2 : this.height - 40 - SPIKE_SIZE / 2;
    mesh.rotation.z = onFloor ? 0 : Math.PI;
    mesh.position.set(this.nextHazardX - this.scrollX, y, 0);
    this.scene.add(mesh);
    this.hazards.push({ worldX: this.nextHazardX, y, mesh });
    this.nextHazardX += 220 + Math.random() * 160;
  }

  _recycleHazards() {
    while (this.hazards.length && this.hazards[0].worldX - this.scrollX < -60) {
      const [h] = this.hazards.splice(0, 1);
      h.mesh.material.dispose();
      this.scene.remove(h.mesh);
    }
    while (this.nextHazardX - this.scrollX < this.width + 100) this._addHazard();
  }

  _checkHazardCollision() {
    const px = this.width * 0.3;
    for (const h of this.hazards) {
      const hx = h.worldX - this.scrollX;
      if (Math.abs(px - hx) < (SPIKE_SIZE + PLAYER_SIZE) / 2.4 && Math.abs(this.player.y - h.y) < (SPIKE_SIZE + PLAYER_SIZE) / 2.4) {
        this.gameOver();
        return;
      }
    }
  }

  _flip() {
    if (this.isGameOver) return;
    this.gravityDir *= -1;
  }
}

import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const LANES = 5;
const LANE_WIDTH = 22;
const TUNNEL_RADIUS = 60;
const FAR_Z = -420;
const BASE_SPEED = 140;
const RING_COUNT = 14;
const RING_SPACING = 32;
const WIRE_COLOR = 0x8fb8d9;

/**
 * Game 14 — Void Runner, rendered as a genuine wireframe tunnel dive
 * (a real PerspectiveCamera instead of the top-down ortho used by the
 * rest of the roster): cool monochrome ring segments recede into the
 * distance while glowing hazard chunks rush toward the camera down five
 * lanes. Strafe to dodge.
 */
export class VoidRunnerGame extends BaseGame {
  init() {
    this.camera = new THREE.PerspectiveCamera(70, this.width / this.height, 0.1, 1000);
    this.camera.position.set(0, 4, 20);
    this.camera.lookAt(0, 0, FAR_Z);

    this._buildTunnel();
    this._buildPlayer();

    this.lane = 0; // -2..2
    this.laneTarget = 0;
    this.hazards = [];
    this.hazardGeo = new THREE.IcosahedronGeometry(7, 0);
    this.spawnTimer = 0;
    this.spawnInterval = 0.9;
    this.speed = BASE_SPEED;
    this.distance = 0;

    this.setScore(0);
    this.lives = 3;
    this._emitLives();
  }

  onKeyDown(code) {
    if ((code === 'ArrowLeft' || code === 'KeyA') && this.laneTarget > -2) this.laneTarget -= 1;
    if ((code === 'ArrowRight' || code === 'KeyD') && this.laneTarget < 2) this.laneTarget += 1;
  }

  update(dt) {
    if (this.isGameOver) return;

    this.lane += (this.laneTarget - this.lane) * Math.min(1, dt * 10);
    this.speed = BASE_SPEED + this.distance * 0.6;
    this.distance += this.speed * dt;
    this.addScore(Math.floor(dt * 20));

    this.rings.forEach((r) => {
      r.mesh.position.z += this.speed * dt;
      if (r.mesh.position.z > this.camera.position.z + 20) r.mesh.position.z -= RING_COUNT * RING_SPACING;
    });

    this.spawnTimer += dt;
    if (this.spawnTimer > this.spawnInterval) { this.spawnTimer = 0; this._spawnHazard(); }

    this._updateHazards(dt);
  }

  render() {
    const px = this.lane * LANE_WIDTH;
    this.playerMesh.position.x += (px - this.playerMesh.position.x) * 0.3;
    this.playerMesh.rotation.z = (px - this.playerMesh.position.x) * -0.05;
    this.hazards.forEach((h) => {
      h.mesh.rotation.x += 0.01; h.mesh.rotation.y += 0.015;
    });
    super.render();
  }

  onResize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  // ======================================================================
  _buildTunnel() {
    this.scene.background = new THREE.Color(0x03040a);
    this.scene.fog = new THREE.Fog(0x03040a, 60, 420);

    this.rings = [];
    const ringGeo = new THREE.EdgesGeometry(new THREE.CircleGeometry(TUNNEL_RADIUS, 16));
    for (let i = 0; i < RING_COUNT; i++) {
      const mat = new THREE.LineBasicMaterial({ color: WIRE_COLOR, transparent: true, opacity: 0.5 });
      const mesh = new THREE.LineSegments(ringGeo, mat);
      mesh.position.z = -i * RING_SPACING;
      this.scene.add(mesh);
      this.rings.push({ mesh });
    }
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.4));
  }

  _buildPlayer() {
    const geo = new THREE.ConeGeometry(3.2, 8, 4);
    const mat = new THREE.MeshBasicMaterial({ color: 0xdff2ff, toneMapped: false, wireframe: false });
    this.playerMesh = new THREE.Mesh(geo, mat);
    this.playerMesh.rotation.x = Math.PI / 2;
    this.playerMesh.position.set(0, 0, this.camera.position.z - 14);
    this.scene.add(this.playerMesh);
  }

  _spawnHazard() {
    const lane = Math.floor(Math.random() * LANES) - 2;
    const mat = new THREE.MeshBasicMaterial({ color: 0xff8f6a, wireframe: true, toneMapped: false });
    const mesh = new THREE.Mesh(this.hazardGeo, mat);
    mesh.position.set(lane * LANE_WIDTH, 0, FAR_Z);
    this.scene.add(mesh);
    this.hazards.push({ lane, mesh, passed: false });
  }

  _updateHazards(dt) {
    this.hazards.forEach((h) => { h.mesh.position.z += this.speed * dt; });

    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      const playerZ = this.playerMesh.position.z;
      if (!h.passed && h.mesh.position.z > playerZ) {
        h.passed = true;
        if (h.lane === Math.round(this.lane)) {
          this.loseLife();
        } else {
          this.addScore(5);
        }
      }
      if (h.mesh.position.z > this.camera.position.z + 30) {
        h.mesh.material.dispose();
        this.scene.remove(h.mesh);
        this.hazards.splice(i, 1);
      }
    }
  }
}

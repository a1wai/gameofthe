import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const FLOOR = 0x8a6a42;
const FLOOR_LINE = 0x6b4f30;
const WALL = 0x4a3320;
const CRATE = 0xb5813f;
const CRATE_DONE = 0x6fae5c;
const TARGET = 0xe0b060;
const PLAYER = 0xd94f3d;

// A hand-authored set of small warehouse levels. '#' wall, '.' floor,
// '@' player start, '$' crate, '*' target, '+' player-on-target, 'X' crate-on-target.
const LEVELS = [
  [
    '#######',
    '#..#..#',
    '#.$.$.#',
    '#..@..#',
    '#.*.*.#',
    '#..#..#',
    '#######',
  ],
  [
    '########',
    '#..#...#',
    '#.$.$..#',
    '#..@...#',
    '#.*...*#',
    '#...$..#',
    '#..*...#',
    '########',
  ],
  [
    '#########',
    '#...#...#',
    '#.$.#.$.#',
    '#.......#',
    '#..@....#',
    '#.*...*.#',
    '#...$...#',
    '#..*....#',
    '#########',
  ],
];

/**
 * Game 03 — Sokoban Shift, reimagined as a wooden crate warehouse: warm
 * timber floor & walls, honey-colored crates, brass floor markers for
 * targets, crates glow soft green once correctly placed.
 */
export class SokobanShiftGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this.levelIndex = 0;
    this.moves = 0;
    this.setScore(0);
    this.lives = 0; // puzzle game — no lives concept

    this._initLighting();
    this._loadLevel(this.levelIndex);
  }

  onKeyDown(code) {
    const dirs = {
      ArrowUp: { x: 0, y: 1 }, KeyW: { x: 0, y: 1 },
      ArrowDown: { x: 0, y: -1 }, KeyS: { x: 0, y: -1 },
      ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
    };
    if (code === 'KeyR') { this._loadLevel(this.levelIndex); return; }
    const d = dirs[code];
    if (d) this._tryMove(d);
  }

  update() {} // fully move-driven, nothing to simulate per-frame

  render() {
    const cx = this.player.x * this.cell + this.cell / 2;
    const cy = this.player.y * this.cell + this.cell / 2;
    this.playerMesh.position.set(cx, cy, 0.5);

    this.crates.forEach((c) => {
      c.mesh.position.set(c.x * this.cell + this.cell / 2, c.y * this.cell + this.cell / 2, 0.4);
      const onTarget = this.targets.some((t) => t.x === c.x && t.y === c.y);
      c.mesh.material.color.set(onTarget ? CRATE_DONE : CRATE);
      c.mesh.material.emissive.set(onTarget ? CRATE_DONE : 0x000000);
      c.mesh.material.emissiveIntensity = onTarget ? 0.4 : 0;
    });

    super.render();
  }

  // ======================================================================
  _initLighting() {
    this.scene.add(new THREE.AmbientLight(0xcaa876, 1.3));
    this.scene.add(new THREE.HemisphereLight(0xcaa876, 0x2a1c10, 0.6));
    const lamp = new THREE.PointLight(0xffdca0, 30, 900, 2);
    lamp.position.set(this.width / 2, this.height / 2, 220);
    this.scene.add(lamp);
  }

  _loadLevel(index) {
    this._clearLevel();
    const layout = LEVELS[index % LEVELS.length];
    const rows = layout.length;
    const cols = Math.max(...layout.map((r) => r.length));
    this.cell = Math.min(this.width / cols, this.height / rows);
    this.screenRoot = new THREE.Group();
    this.screenRoot.position.set((this.width - cols * this.cell) / 2, (this.height - rows * this.cell) / 2, 0);
    this.scene.add(this.screenRoot);

    this.walls = [];
    this.targets = [];
    this.crates = [];
    this.moves = 0;

    const wallGeo = new THREE.BoxGeometry(this.cell * 0.98, this.cell * 0.98, this.cell);
    const wallMat = new THREE.MeshStandardMaterial({ color: WALL, roughness: 0.85 });
    const floorTex = this._createFloorTexture();
    floorTex.repeat.set(cols, rows);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(cols * this.cell, rows * this.cell),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 })
    );
    floor.position.set((cols * this.cell) / 2, (rows * this.cell) / 2, -0.6);
    this.screenRoot.add(floor);
    this.floorMesh = floor;

    const targetGeo = new THREE.CircleGeometry(this.cell * 0.22, 20);
    const targetMat = new THREE.MeshBasicMaterial({ color: TARGET, toneMapped: false });
    const crateGeo = new THREE.BoxGeometry(this.cell * 0.82, this.cell * 0.82, this.cell * 0.7);

    // rows read top-to-bottom in the text layout; flip to Y-up world rows.
    for (let ry = 0; ry < rows; ry++) {
      const worldY = rows - 1 - ry;
      const row = layout[ry];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '#') {
          const mesh = new THREE.Mesh(wallGeo, wallMat);
          mesh.position.set((x + 0.5) * this.cell, (worldY + 0.5) * this.cell, 0);
          this.screenRoot.add(mesh);
          this.walls.push({ x, y: worldY });
        } else if (ch === '*' || ch === '+') {
          const mesh = new THREE.Mesh(targetGeo, targetMat);
          mesh.position.set((x + 0.5) * this.cell, (worldY + 0.5) * this.cell, 0.1);
          this.screenRoot.add(mesh);
          this.targets.push({ x, y: worldY });
          if (ch === '+') this.player = { x, y: worldY };
        } else if (ch === '$' || ch === 'X') {
          const mesh = new THREE.Mesh(crateGeo, new THREE.MeshStandardMaterial({ color: CRATE, roughness: 0.6 }));
          this.screenRoot.add(mesh);
          this.crates.push({ x, y: worldY, mesh });
          if (ch === 'X') this.targets.push({ x, y: worldY });
        } else if (ch === '@') {
          this.player = { x, y: worldY };
        }
      }
    }

    this.playerMesh = new THREE.Mesh(
      new THREE.SphereGeometry(this.cell * 0.3, 14, 14),
      new THREE.MeshStandardMaterial({ color: PLAYER, emissive: PLAYER, emissiveIntensity: 0.4, roughness: 0.4 })
    );
    this.screenRoot.add(this.playerMesh);
  }

  _createFloorTexture() {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${new THREE.Color(FLOOR).getHexString()}`;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = `#${new THREE.Color(FLOOR_LINE).getHexString()}`;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  _isWall(x, y) { return this.walls.some((w) => w.x === x && w.y === y); }
  _crateAt(x, y) { return this.crates.find((c) => c.x === x && c.y === y); }

  _tryMove(d) {
    const nx = this.player.x + d.x;
    const ny = this.player.y + d.y;
    if (this._isWall(nx, ny)) return;

    const crate = this._crateAt(nx, ny);
    if (crate) {
      const cnx = nx + d.x, cny = ny + d.y;
      if (this._isWall(cnx, cny) || this._crateAt(cnx, cny)) return;
      crate.x = cnx; crate.y = cny;
    }

    this.player.x = nx; this.player.y = ny;
    this.moves += 1;
    this.setScore(this.moves);

    if (this.crates.every((c) => this.targets.some((t) => t.x === c.x && t.y === c.y))) {
      this._levelComplete();
    }
  }

  _levelComplete() {
    if (this.levelIndex >= LEVELS.length - 1) {
      this.gameOver();
      return;
    }
    this.levelIndex += 1;
    this._loadLevel(this.levelIndex);
  }

  _clearLevel() {
    if (!this.screenRoot) return;
    this.screenRoot.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (obj.material.map) obj.material.map.dispose();
        obj.material.dispose();
      }
    });
    this.scene.remove(this.screenRoot);
  }
}

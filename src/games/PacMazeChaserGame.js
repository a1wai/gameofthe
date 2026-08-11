import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const COLS = 19; // must be odd
const ROWS = 15; // must be odd
const PLAYER_STEP = 0.15;
const GHOST_STEP = 0.19;
const FRIGHT_DURATION = 6;

const STONE = 0x8a8070;
const FLOOR_DARK = 0x3a3128;
const FLOOR_LINE = 0x282018;
const TORCH_FLAME = 0xffa64d;
const PLAYER_COLOR = 0xffd27a;
const PELLET_COLOR = 0xe8c98a;
const GHOST_COLORS = [0xbcd4ff, 0xd9bfff, 0xbfffd0];
const FRIGHT_COLOR = 0x9fb8ff;

const DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
const KEY_DIRS = {
  ArrowUp: { x: 0, y: 1 }, KeyW: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 }, KeyS: { x: 0, y: -1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};

/**
 * Game 02 — Pac-Maze Chaser, reimagined as a haunted stone labyrinth:
 * torch-lit dungeon corridors, a lantern-bearing explorer, pale
 * will-o'-wisp ghosts, and glowing motes to collect. Grid-based perfect
 * maze (randomized DFS), regenerated fresh every time it's cleared.
 */
export class PacMazeChaserGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this.cell = Math.min(this.width / COLS, this.height / ROWS);
    this.screenRoot = new THREE.Group();
    this.screenRoot.position.set((this.width - COLS * this.cell) / 2, (this.height - ROWS * this.cell) / 2, 0);
    this.scene.add(this.screenRoot);

    this._initLighting();
    this.setScore(0);
    this.lives = 3;
    this._emitLives();
    this.frightTimer = 0;

    this._buildLevel();
  }

  onKeyDown(code) {
    const d = KEY_DIRS[code];
    if (d) this.nextDir = d;
  }

  update(dt) {
    if (this.isGameOver) return;

    if (this.frightTimer > 0) {
      this.frightTimer -= dt;
      if (this.frightTimer <= 0) this.ghosts.forEach((g) => { g.frightened = false; });
    }

    this._updatePlayer(dt);
    this._updateGhosts(dt);
    this._checkGhostCollisions();

    if (this.pelletsRemaining <= 0) this._nextLevel();
  }

  render() {
    const p = this.player;
    p.mesh.position.set((p.px + 0.5) * this.cell, (p.py + 0.5) * this.cell, 0.5);
    const bob = Math.sin(this.elapsed * 8) * 1.5;
    p.mesh.position.z = 0.5 + bob * 0.02;

    this.ghosts.forEach((g) => {
      g.mesh.position.set((g.px + 0.5) * this.cell, (g.py + 0.5) * this.cell, 0.5);
      const targetColor = g.frightened ? FRIGHT_COLOR : g.baseColor;
      g.mesh.material.color.lerp(new THREE.Color(targetColor), 0.2);
      g.mesh.material.emissive.copy(g.mesh.material.color);
    });

    this.torches.forEach((t, i) => {
      t.light.intensity = t.baseIntensity + Math.sin(this.elapsed * 9 + i * 3.1) * t.baseIntensity * 0.25;
    });

    super.render();
  }

  // ======================================================================
  _initLighting() {
    // Looking straight down means only ambient/hemi light ever reaches the
    // tops of the walls (torch point-lights mostly graze their sides) — so
    // this needs to carry the whole scene's base visibility, not just fill.
    this.scene.add(new THREE.AmbientLight(0x8a8070, 1.3));
    this.scene.add(new THREE.HemisphereLight(0x7a6c50, 0x1a140c, 0.6));
  }

  _buildLevel() {
    this.maze = this._generateMaze();
    this._buildFloorAndWalls();
    this._placeTorches();

    this.player = { gx: 1, gy: 1, px: 1, py: 1, dir: { x: 0, y: 0 }, nextDir: { x: 0, y: 0 }, stepTimer: 0 };
    this.player.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(this.cell * 0.32, 14, 14),
      new THREE.MeshStandardMaterial({ color: PLAYER_COLOR, emissive: PLAYER_COLOR, emissiveIntensity: 0.7, roughness: 0.4 })
    );
    this.screenRoot.add(this.player.mesh);
    this.nextDir = { x: 0, y: 0 };

    this._buildPellets();
    this._buildGhosts();
  }

  _generateMaze() {
    const grid = Array.from({ length: ROWS }, () => new Array(COLS).fill(true));
    const stack = [[1, 1]];
    grid[1][1] = false;
    while (stack.length) {
      const [cx, cy] = stack[stack.length - 1];
      const options = [[2, 0], [-2, 0], [0, 2], [0, -2]]
        .map(([dx, dy]) => ({ nx: cx + dx, ny: cy + dy, wx: cx + dx / 2, wy: cy + dy / 2 }))
        .filter(({ nx, ny }) => ny > 0 && ny < ROWS - 1 && nx > 0 && nx < COLS - 1 && grid[ny][nx]);
      if (options.length === 0) { stack.pop(); continue; }
      const pick = options[Math.floor(Math.random() * options.length)];
      grid[pick.wy][pick.wx] = false;
      grid[pick.ny][pick.nx] = false;
      stack.push([pick.nx, pick.ny]);
    }
    return grid;
  }

  _isWall(gx, gy) {
    if (gx < 0 || gx >= COLS || gy < 0 || gy >= ROWS) return true;
    return this.maze[gy][gx];
  }

  _buildFloorAndWalls() {
    const floorTex = this._createFloorTexture();
    floorTex.repeat.set(COLS, ROWS);
    this.floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(COLS * this.cell, ROWS * this.cell),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95 })
    );
    this.floorMesh.position.set((COLS * this.cell) / 2, (ROWS * this.cell) / 2, -0.6);
    this.screenRoot.add(this.floorMesh);

    const wallGeo = new THREE.BoxGeometry(this.cell * 0.98, this.cell * 0.98, this.cell);
    this.wallMeshes = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (!this.maze[y][x]) continue;
        const shade = 0.85 + Math.random() * 0.3;
        const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(STONE).multiplyScalar(shade), roughness: 0.9 });
        const mesh = new THREE.Mesh(wallGeo, mat);
        mesh.position.set((x + 0.5) * this.cell, (y + 0.5) * this.cell, 0);
        this.screenRoot.add(mesh);
        this.wallMeshes.push(mesh);
      }
    }
  }

  _createFloorTexture() {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${new THREE.Color(FLOOR_DARK).getHexString()}`;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = `#${new THREE.Color(FLOOR_LINE).getHexString()}`;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  _placeTorches() {
    this.torches = [];
    const openCells = [];
    for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) if (!this.maze[y][x]) openCells.push([x, y]);
    for (let i = 0; i < openCells.length; i += 11) {
      const [x, y] = openCells[i];
      const light = new THREE.PointLight(TORCH_FLAME, 6, this.cell * 6, 2);
      light.position.set((x + 0.5) * this.cell, (y + 0.5) * this.cell, this.cell * 0.6);
      this.screenRoot.add(light);
      const flame = new THREE.Mesh(
        new THREE.SphereGeometry(this.cell * 0.1, 8, 8),
        new THREE.MeshBasicMaterial({ color: TORCH_FLAME, toneMapped: false })
      );
      flame.position.copy(light.position);
      this.screenRoot.add(flame);
      this.torches.push({ light, flame, baseIntensity: 6 });
    }
  }

  _buildPellets() {
    this.pellets = [];
    const geo = new THREE.SphereGeometry(this.cell * 0.08, 8, 8);
    const powerGeo = new THREE.SphereGeometry(this.cell * 0.2, 10, 10);
    const mat = new THREE.MeshBasicMaterial({ color: PELLET_COLOR, toneMapped: false });
    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLS - 1; x++) {
        if (this.maze[y][x]) continue;
        if (x === 1 && y === 1) continue; // player start
        const isPower = (x % 8 === 1 && y % 6 === 1);
        const mesh = new THREE.Mesh(isPower ? powerGeo : geo, mat.clone());
        mesh.position.set((x + 0.5) * this.cell, (y + 0.5) * this.cell, 0.3);
        this.screenRoot.add(mesh);
        this.pellets.push({ x, y, power: isPower, mesh });
      }
    }
    this.pelletsRemaining = this.pellets.length;
  }

  _buildGhosts() {
    const spawnPoints = [[COLS - 2, ROWS - 2], [COLS - 2, 1], [1, ROWS - 2]];
    this.ghosts = spawnPoints.map(([gx, gy], i) => {
      const color = GHOST_COLORS[i % GHOST_COLORS.length];
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(this.cell * 0.3, 12, 12),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, transparent: true, opacity: 0.85, roughness: 0.5 })
      );
      this.screenRoot.add(mesh);
      return { gx, gy, px: gx, py: gy, dir: { x: 0, y: 0 }, stepTimer: Math.random() * GHOST_STEP, frightened: false, baseColor: color, mesh };
    });
  }

  // ======================================================================
  _updatePlayer(dt) {
    const p = this.player;
    p.stepTimer += dt;
    if (p.stepTimer < PLAYER_STEP) return;

    const tryDir = this.nextDir.x || this.nextDir.y ? this.nextDir : p.dir;
    if (!this._isWall(p.gx + tryDir.x, p.gy + tryDir.y)) p.dir = tryDir;
    if (p.dir.x === 0 && p.dir.y === 0) return;
    if (this._isWall(p.gx + p.dir.x, p.gy + p.dir.y)) return;

    p.stepTimer = 0;
    p.gx += p.dir.x; p.gy += p.dir.y;
    p.px = p.gx; p.py = p.gy;

    const eaten = this.pellets.find((pl) => !pl.eaten && pl.x === p.gx && pl.y === p.gy);
    if (eaten) {
      eaten.eaten = true;
      eaten.mesh.visible = false;
      this.pelletsRemaining -= 1;
      this.addScore(eaten.power ? 50 : 10);
      if (eaten.power) {
        this.frightTimer = FRIGHT_DURATION;
        this.ghosts.forEach((g) => { g.frightened = true; });
      }
    }
  }

  _updateGhosts(dt) {
    this.ghosts.forEach((g) => {
      g.stepTimer += dt;
      if (g.stepTimer < GHOST_STEP) return;
      g.stepTimer = 0;

      // Ghosts don't reverse into where they came from unless it's a dead end.
      const passable = DIRS.filter((d) => !this._isWall(g.gx + d.x, g.gy + d.y));
      const forward = passable.filter((d) => !(d.x === -g.dir.x && d.y === -g.dir.y));
      const options = forward.length > 0 ? forward : passable;

      if (options.length === 0) return;
      let choice;
      if (g.frightened) {
        choice = options[Math.floor(Math.random() * options.length)];
      } else {
        choice = options.reduce((best, d) => {
          const dist = Math.hypot(g.gx + d.x - this.player.gx, g.gy + d.y - this.player.gy);
          return dist < best.dist ? { d, dist } : best;
        }, { d: options[0], dist: Infinity }).d;
      }
      g.dir = choice;
      g.gx += choice.x; g.gy += choice.y;
      g.px = g.gx; g.py = g.gy;
    });
  }

  _checkGhostCollisions() {
    for (const g of this.ghosts) {
      if (g.gx !== this.player.gx || g.gy !== this.player.gy) continue;
      if (g.frightened) {
        this.addScore(200);
        g.gx = COLS - 2; g.gy = ROWS - 2; g.px = g.gx; g.py = g.gy;
        g.frightened = false;
      } else {
        this.loseLife();
        if (!this.isGameOver) this._resetPositions();
        return;
      }
    }
  }

  _resetPositions() {
    this.player.gx = this.player.gy = this.player.px = this.player.py = 1;
    this.player.dir = { x: 0, y: 0 };
    this.nextDir = { x: 0, y: 0 };
    const spawnPoints = [[COLS - 2, ROWS - 2], [COLS - 2, 1], [1, ROWS - 2]];
    this.ghosts.forEach((g, i) => {
      g.gx = spawnPoints[i][0]; g.gy = spawnPoints[i][1];
      g.px = g.gx; g.py = g.gy; g.frightened = false;
    });
    this.frightTimer = 0;
  }

  _nextLevel() {
    this.wallMeshes.forEach((m) => { m.geometry.dispose(); m.material.dispose(); this.screenRoot.remove(m); });
    this.pellets.forEach((p) => { p.mesh.geometry.dispose(); p.mesh.material.dispose(); this.screenRoot.remove(p.mesh); });
    this.ghosts.forEach((g) => { g.mesh.geometry.dispose(); g.mesh.material.dispose(); this.screenRoot.remove(g.mesh); });
    this.torches.forEach((t) => {
      this.screenRoot.remove(t.light);
      t.flame.geometry.dispose(); t.flame.material.dispose(); this.screenRoot.remove(t.flame);
    });
    this.floorMesh.geometry.dispose(); this.floorMesh.material.map.dispose(); this.floorMesh.material.dispose();
    this.screenRoot.remove(this.floorMesh);
    this.player.mesh.geometry.dispose(); this.player.mesh.material.dispose(); this.screenRoot.remove(this.player.mesh);
    this.addScore(100);
    this._buildLevel();
  }
}

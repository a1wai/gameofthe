import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const SIZE = 4;
const TILE_COLORS = {
  2: 0xf2ece2, 4: 0xf0e4c8, 8: 0xf2c98a, 16: 0xf2ac6f,
  32: 0xf28f6a, 64: 0xf2704f, 128: 0xe8d17a, 256: 0xe8c85a,
  512: 0xe8bd3a, 1024: 0xe8b21a, 2048: 0xd94fd9,
};
const BOARD_BG = 0xd9c9a8;
const CELL_BG = 0xe8ddc4;

const DIR_KEYS = {
  ArrowUp: { x: 0, y: 1 }, KeyW: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 }, KeyS: { x: 0, y: -1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};

/**
 * Game 43 — Number Merge 2048: soft pastel paper-craft tiles on a warm
 * cream board. Slide with the arrow keys to merge matching numbers.
 */
export class NumberMerge2048Game extends BaseGame {
  init() {
    this.useOrthoWorld();
    this.cell = Math.min(this.width, this.height) / (SIZE + 1);
    this.gap = this.cell * 0.1;
    const boardSize = SIZE * this.cell + (SIZE + 1) * this.gap;
    this.originX = (this.width - boardSize) / 2 + this.gap;
    this.originY = (this.height - boardSize) / 2 + this.gap;

    this._buildBoardBackdrop(boardSize);
    this.tileGeo = new THREE.PlaneGeometry(this.cell * 0.92, this.cell * 0.92);
    this.labelGeo = new THREE.PlaneGeometry(this.cell * 0.7, this.cell * 0.7);
    this.board = Array.from({ length: SIZE }, () => new Array(SIZE).fill(null));
    this.tilePool = [];
    this.moving = false;

    this._spawnTile();
    this._spawnTile();

    this.setScore(0);
    this.lives = 0; // untimed puzzle

    this.scene.add(new THREE.AmbientLight(0xffffff, 1));
  }

  onKeyDown(code) {
    const d = DIR_KEYS[code];
    if (d && !this.moving && !this.isGameOver) this._move(d);
  }

  update() {} // fully input-driven

  render() { super.render(); }

  // ======================================================================
  _buildBoardBackdrop(boardSize) {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(boardSize, boardSize), new THREE.MeshBasicMaterial({ color: BOARD_BG }));
    board.position.set(this.width / 2, this.height / 2, -0.5);
    this.scene.add(board);

    const cellGeo = new THREE.PlaneGeometry(this.cell, this.cell);
    const cellMat = new THREE.MeshBasicMaterial({ color: CELL_BG });
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        const mesh = new THREE.Mesh(cellGeo, cellMat);
        mesh.position.set(...this._cellPos(col, row), -0.2);
        this.scene.add(mesh);
      }
    }
  }

  _cellPos(col, row) {
    return [this.originX + col * (this.cell + this.gap) + this.cell / 2, this.originY + row * (this.cell + this.gap) + this.cell / 2];
  }

  _createTileTexture(value) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = value >= 8 ? '#fffaf0' : '#6a5a44';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${value < 100 ? 48 : value < 1000 ? 40 : 32}px Georgia, serif`;
    ctx.fillText(String(value), size / 2, size / 2 + 4);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _spawnTile() {
    const empties = [];
    for (let row = 0; row < SIZE; row++) for (let col = 0; col < SIZE; col++) if (!this.board[row][col]) empties.push({ col, row });
    if (empties.length === 0) return;
    const { col, row } = empties[Math.floor(Math.random() * empties.length)];
    const value = Math.random() < 0.9 ? 2 : 4;
    this.board[row][col] = this._makeTile(value, col, row);
  }

  _makeTile(value, col, row) {
    const mat = new THREE.MeshBasicMaterial({ color: TILE_COLORS[value] || 0xb03a9a });
    const mesh = new THREE.Mesh(this.tileGeo, mat);
    const [x, y] = this._cellPos(col, row);
    mesh.position.set(x, y, 0.1);
    this.scene.add(mesh);

    const labelTex = this._createTileTexture(value);
    const label = new THREE.Mesh(this.labelGeo, new THREE.MeshBasicMaterial({ map: labelTex, transparent: true }));
    label.position.set(x, y, 0.2);
    this.scene.add(label);

    return { value, mesh, label };
  }

  /** tile.mesh/label geometries are shared (this.tileGeo/labelGeo) — only their per-instance material+texture need disposing. */
  _removeTile(tile) {
    tile.mesh.material.dispose();
    tile.label.material.map.dispose();
    tile.label.material.dispose();
    this.scene.remove(tile.mesh);
    this.scene.remove(tile.label);
  }

  _move(d) {
    let moved = false;
    let gained = 0;
    // Walk the grid from the far edge in the movement direction inward, so
    // tiles compact toward that edge without re-processing a tile twice.
    const order = [];
    for (let i = 0; i < SIZE; i++) order.push(i);
    const rowsOrder = d.y === 1 ? [...order].reverse() : order;
    const colsOrder = d.x === 1 ? [...order].reverse() : order;

    for (const row of rowsOrder) {
      for (const col of colsOrder) {
        const tile = this.board[row][col];
        if (!tile) continue;
        let [cc, cr] = [col, row];
        let merged = false;
        while (true) {
          const nc = cc + d.x, nr = cr + d.y;
          if (nc < 0 || nc >= SIZE || nr < 0 || nr >= SIZE) break;
          const occupant = this.board[nr][nc];
          if (!occupant) {
            this.board[nr][nc] = tile; this.board[cr][cc] = null;
            cc = nc; cr = nr;
            moved = true;
          } else if (!merged && occupant.value === tile.value && !occupant.justMerged) {
            this.board[nr][nc] = tile; this.board[cr][cc] = null;
            tile.value *= 2;
            tile.justMerged = true;
            gained += tile.value;
            this._removeTile(occupant);
            const [x, y] = this._cellPos(nc, nr);
            tile.mesh.position.set(x, y, 0.1);
            tile.mesh.material.color.set(TILE_COLORS[tile.value] || 0xb03a9a);
            this.scene.remove(tile.label);
            tile.label.material.map.dispose();
            tile.label.material.dispose();
            const labelTex = this._createTileTexture(tile.value);
            tile.label = new THREE.Mesh(this.labelGeo, new THREE.MeshBasicMaterial({ map: labelTex, transparent: true }));
            tile.label.position.set(x, y, 0.2);
            this.scene.add(tile.label);
            cc = nc; cr = nr;
            merged = true;
            moved = true;
          } else {
            break;
          }
        }
      }
    }

    if (moved) {
      this.addScore(gained);
      this.board.forEach((row) => row.forEach((t) => { if (t) t.justMerged = false; }));
      this._syncPositions();
      this._spawnTile();
      if (!this._hasMoves()) this.gameOver();
    }
  }

  _syncPositions() {
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        const tile = this.board[row][col];
        if (!tile) continue;
        const [x, y] = this._cellPos(col, row);
        tile.mesh.position.set(x, y, 0.1);
        tile.label.position.set(x, y, 0.2);
      }
    }
  }

  _hasMoves() {
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        if (!this.board[row][col]) return true;
        const v = this.board[row][col].value;
        if (col < SIZE - 1 && this.board[row][col + 1]?.value === v) return true;
        if (row < SIZE - 1 && this.board[row + 1][col]?.value === v) return true;
      }
    }
    return false;
  }
}

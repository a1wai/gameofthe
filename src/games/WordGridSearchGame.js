import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const SIZE = 10;
const WORDS = ['ARCADE', 'PIXEL', 'QUEST', 'MAZE', 'CRYSTAL', 'VAULT', 'SPARK', 'RELIC'];
const DIRECTIONS = [
  { x: 1, y: 0 }, { x: 0, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 },
];
const INK = 0x3a2a18;
const PARCHMENT = 0xe8d9ae;
const FOUND_HIGHLIGHT = 0xc9a24b;

/**
 * Game 42 — Word Grid Search: a weathered parchment page, hand-inked
 * letters, hidden words to trace. Click the first letter then the
 * last letter of a word (any of the 8 compass directions) to claim it.
 */
export class WordGridSearchGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this.cell = Math.min(this.width, this.height) / (SIZE + 1);
    this.originX = (this.width - SIZE * this.cell) / 2;
    this.originY = (this.height - SIZE * this.cell) / 2;

    this._buildParchment();
    this.grid = this._generateGrid();
    this._buildLetterMeshes();

    this.selection = null;
    this.foundWords = new Set();
    this.setScore(0);
    this.lives = 0; // untimed puzzle

    this.scene.add(new THREE.AmbientLight(0xffffff, 1));
  }

  onPointerDown(pos) {
    const col = Math.floor((pos.x - this.originX) / this.cell);
    const row = Math.floor((pos.y - this.originY) / this.cell);
    if (col < 0 || col >= SIZE || row < 0 || row >= SIZE) return;

    if (!this.selection) {
      this.selection = { col, row };
    } else {
      this._tryClaim(this.selection, { col, row });
      this.selection = null;
    }
  }

  update() {} // fully click-driven

  render() { super.render(); }

  // ======================================================================
  _buildParchment() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${new THREE.Color(PARCHMENT).getHexString()}`;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = `rgba(120,90,50,${Math.random() * 0.08})`;
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), new THREE.MeshBasicMaterial({ map: tex }));
    bg.position.set(this.width / 2, this.height / 2, -1);
    this.scene.add(bg);
  }

  _generateGrid() {
    const grid = Array.from({ length: SIZE }, () => new Array(SIZE).fill(null));
    const placements = [];
    for (const word of WORDS) {
      let placed = false;
      for (let attempt = 0; attempt < 60 && !placed; attempt++) {
        const dir = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
        const flip = Math.random() < 0.5 ? 1 : -1;
        const d = { x: dir.x * flip, y: dir.y * flip };
        const col = Math.floor(Math.random() * SIZE);
        const row = Math.floor(Math.random() * SIZE);
        const endCol = col + d.x * (word.length - 1);
        const endRow = row + d.y * (word.length - 1);
        if (endCol < 0 || endCol >= SIZE || endRow < 0 || endRow >= SIZE) continue;

        let fits = true;
        for (let i = 0; i < word.length; i++) {
          const c = grid[row + d.y * i][col + d.x * i];
          if (c !== null && c !== word[i]) { fits = false; break; }
        }
        if (!fits) continue;

        for (let i = 0; i < word.length; i++) grid[row + d.y * i][col + d.x * i] = word[i];
        placements.push({ word, col, row, d });
        placed = true;
      }
    }
    this.placements = placements;

    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        if (!grid[row][col]) grid[row][col] = alphabet[Math.floor(Math.random() * alphabet.length)];
      }
    }
    return grid;
  }

  _buildLetterMeshes() {
    this.letterMeshes = [];
    for (let row = 0; row < SIZE; row++) {
      for (let col = 0; col < SIZE; col++) {
        const tex = this._createLetterTexture(this.grid[row][col]);
        const mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(this.cell * 0.9, this.cell * 0.9),
          new THREE.MeshBasicMaterial({ map: tex, transparent: true })
        );
        mesh.position.set(this.originX + col * this.cell + this.cell / 2, this.originY + row * this.cell + this.cell / 2, 0);
        this.scene.add(mesh);
        this.letterMeshes.push({ col, row, mesh, highlightMesh: this._buildHighlight(col, row) });
      }
    }
  }

  _buildHighlight(col, row) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(this.cell * 0.94, this.cell * 0.94),
      new THREE.MeshBasicMaterial({ color: FOUND_HIGHLIGHT, transparent: true, opacity: 0.45 })
    );
    mesh.position.set(this.originX + col * this.cell + this.cell / 2, this.originY + row * this.cell + this.cell / 2, -0.1);
    mesh.visible = false;
    this.scene.add(mesh);
    return mesh;
  }

  _createLetterTexture(letter) {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${new THREE.Color(INK).getHexString()}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${size * 0.6}px Georgia, serif`;
    ctx.fillText(letter, size / 2, size / 2 + 2);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _tryClaim(start, end) {
    const dx = end.col - start.col, dy = end.row - start.row;
    const len = Math.max(Math.abs(dx), Math.abs(dy)) + 1;
    if (dx !== 0 && dy !== 0 && Math.abs(dx) !== Math.abs(dy)) return; // not a straight line
    const d = { x: Math.sign(dx), y: Math.sign(dy) };

    for (const p of this.placements) {
      if (this.foundWords.has(p.word)) continue;
      const wordEndCol = p.col + p.d.x * (p.word.length - 1);
      const wordEndRow = p.row + p.d.y * (p.word.length - 1);
      const matchesForward = p.col === start.col && p.row === start.row && wordEndCol === end.col && wordEndRow === end.row;
      const matchesBackward = p.col === end.col && p.row === end.row && wordEndCol === start.col && wordEndRow === start.row;
      if ((matchesForward || matchesBackward) && p.word.length === len && (d.x === p.d.x && d.y === p.d.y || d.x === -p.d.x && d.y === -p.d.y)) {
        this.foundWords.add(p.word);
        for (let i = 0; i < p.word.length; i++) {
          const col = p.col + p.d.x * i, row = p.row + p.d.y * i;
          const lm = this.letterMeshes.find((m) => m.col === col && m.row === row);
          if (lm) lm.highlightMesh.visible = true;
        }
        this.addScore(p.word.length * 10);
        if (this.foundWords.size === WORDS.length) this.gameOver();
        return;
      }
    }
  }
}

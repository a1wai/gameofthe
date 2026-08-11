import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { BaseGame } from '../core/BaseGame.js';

const COLS = 30;
const STEP_SEC = 0.085;
const PLAYER_COLOR = 0xd9a441; // copper trace
const AI_COLOR = 0x7fb8d4;     // silver-blue trace
const BOARD_BG = 0x0e2318;

const DIRS = {
  ArrowUp: { x: 0, y: 1 }, KeyW: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 }, KeyS: { x: 0, y: -1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};
const ALL_DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];

/**
 * Game 04 — Light Cycle Grid, reimagined as a circuit board: a dark PCB
 * backdrop with faint etched traces, the player laying a copper trace
 * and an AI rival laying a silver-blue one. Cross a trace (yours,
 * theirs, or the board edge) and you're fried.
 */
export class LightCycleGridGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this.cell = this.width / COLS;
    this.rows = Math.max(10, Math.floor(this.height / this.cell));

    this._initPostFX();
    this._buildBoard();

    this.stepTimer = 0;
    this.player = { x: Math.floor(COLS * 0.25), y: Math.floor(this.rows / 2), dir: { x: 1, y: 0 } };
    this.ai = { x: Math.floor(COLS * 0.75), y: Math.floor(this.rows / 2), dir: { x: -1, y: 0 } };
    this.nextDir = this.player.dir;

    this.trailGeo = new THREE.PlaneGeometry(this.cell * 0.9, this.cell * 0.9);
    this.playerTrailMat = new THREE.MeshBasicMaterial({ color: PLAYER_COLOR, toneMapped: false });
    this.aiTrailMat = new THREE.MeshBasicMaterial({ color: AI_COLOR, toneMapped: false });

    this.occupied = new Set(); // "x,y" -> owner ('p'|'a') across both trails + walls
    this._layTrail(this.player, 'p');
    this._layTrail(this.ai, 'a');

    this.setScore(0);
    this.lives = 0; // single round, win/lose — not a lives-based game
  }

  onKeyDown(code) {
    const d = DIRS[code];
    if (!d) return;
    if (d.x === -this.player.dir.x && d.y === -this.player.dir.y) return;
    this.nextDir = d;
  }

  update(dt) {
    if (this.isGameOver) return;
    this.stepTimer += dt;
    if (this.stepTimer < STEP_SEC) return;
    this.stepTimer = 0;

    this.player.dir = this.nextDir;
    this._stepAi();

    const pNext = { x: this.player.x + this.player.dir.x, y: this.player.y + this.player.dir.y };
    const aNext = { x: this.ai.x + this.ai.dir.x, y: this.ai.y + this.ai.dir.y };

    const playerCrashed = this._isBlocked(pNext) || (pNext.x === aNext.x && pNext.y === aNext.y);
    const aiCrashed = this._isBlocked(aNext) || (pNext.x === aNext.x && pNext.y === aNext.y);

    if (playerCrashed && aiCrashed) { this._finish('DRAW'); return; }
    if (playerCrashed) { this._finish('LOSE'); return; }
    if (aiCrashed) { this._finish('WIN'); return; }

    this.player.x = pNext.x; this.player.y = pNext.y;
    this.ai.x = aNext.x; this.ai.y = aNext.y;
    this._layTrail(this.player, 'p');
    this._layTrail(this.ai, 'a');
    this.addScore(1);
  }

  render() {
    if (this.composer) this.composer.render(); else super.render();
  }

  onResize(width, height) {
    super.onResize(width, height);
    if (this.composer) { this.composer.setSize(width, height); this.bloomPass?.setSize(width, height); }
  }

  destroy() {
    super.destroy();
    this.composer?.dispose();
  }

  // ======================================================================
  _initPostFX() {
    this.composer?.dispose();
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(this.width, this.height), 0.5, 0.4, 0.55);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  _buildBoard() {
    const boardTex = this._createBoardTexture();
    boardTex.repeat.set(COLS / 4, this.rows / 4);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(COLS * this.cell, this.rows * this.cell),
      new THREE.MeshBasicMaterial({ map: boardTex, color: BOARD_BG })
    );
    board.position.set((COLS * this.cell) / 2, (this.rows * this.cell) / 2, -0.5);
    this.scene.add(board);
  }

  /** A faint etched-trace pattern tile for the PCB backdrop. */
  _createBoardTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0a1c14';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(90, 140, 110, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.3); ctx.lineTo(size * 0.6, size * 0.3); ctx.lineTo(size * 0.6, size);
    ctx.moveTo(size * 0.2, 0); ctx.lineTo(size * 0.2, size * 0.5); ctx.lineTo(size, size * 0.5);
    ctx.stroke();
    ctx.fillStyle = 'rgba(120, 170, 140, 0.4)';
    ctx.beginPath(); ctx.arc(size * 0.6, size * 0.3, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(size * 0.2, size * 0.5, 2, 0, Math.PI * 2); ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  _key(pos) { return `${pos.x},${pos.y}`; }

  _isBlocked(pos) {
    if (pos.x < 0 || pos.x >= COLS || pos.y < 0 || pos.y >= this.rows) return true;
    return this.occupied.has(this._key(pos));
  }

  _layTrail(entity, owner) {
    this.occupied.add(this._key(entity));
    const mat = owner === 'p' ? this.playerTrailMat : this.aiTrailMat;
    const mesh = new THREE.Mesh(this.trailGeo, mat);
    mesh.position.set(entity.x * this.cell + this.cell / 2, entity.y * this.cell + this.cell / 2, 0);
    this.scene.add(mesh);
  }

  _stepAi() {
    const ahead = { x: this.ai.x + this.ai.dir.x, y: this.ai.y + this.ai.dir.y };
    if (!this._isBlocked(ahead) && Math.random() > 0.08) return; // mostly drives straight

    const options = ALL_DIRS.filter((d) => {
      if (d.x === -this.ai.dir.x && d.y === -this.ai.dir.y) return false;
      return !this._isBlocked({ x: this.ai.x + d.x, y: this.ai.y + d.y });
    });
    if (options.length > 0) this.ai.dir = options[Math.floor(Math.random() * options.length)];
  }

  _finish(result) {
    // Apply the win bonus before gameOver() captures the final score, so the
    // modal's "final score" readout and the live HUD counter never disagree.
    if (result === 'WIN') this.addScore(50);
    this.gameOver();
  }
}

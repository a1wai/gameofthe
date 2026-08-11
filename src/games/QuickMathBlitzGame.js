import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const ROUND_TIME = 8;
const CHALK = 0xf0ece0;
const BOARD_GREEN = 0x1f3d2b;
const OPTION_COUNT = 4;

/**
 * Game 44 — Quick Math Blitz: a green chalkboard classroom. A chalk-
 * scrawled arithmetic problem appears with four answer choices — pick
 * the right one before the clock (drawn as a shrinking chalk arc) runs
 * out.
 */
export class QuickMathBlitzGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this._buildBoard();
    this._buildTimerArc();

    this.timeLeft = ROUND_TIME;
    this.choices = [];
    // Fixed-size boxes reused every round — sharing these avoids leaking a
    // fresh PlaneGeometry per question/option on every _nextProblem() call.
    this.problemGeo = new THREE.PlaneGeometry(this.width * 0.7, this.height * 0.25);
    this.optionGeo = new THREE.PlaneGeometry(this.width * 0.42, this.height * 0.16);
    this.setScore(0);
    this.lives = 3;
    this._emitLives();

    this.scene.add(new THREE.AmbientLight(0xffffff, 1));
    this._nextProblem();
  }

  onPointerDown(pos) {
    const hit = this.choices.find((o) => Math.abs(pos.x - o.x) < o.w / 2 && Math.abs(pos.y - o.y) < o.h / 2);
    if (hit) this._answer(hit.value);
  }

  update(dt) {
    if (this.isGameOver) return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) this._answer(null);
  }

  render() {
    const frac = Math.max(0, this.timeLeft / ROUND_TIME);
    this.timerArc.scale.x = frac;
    this.timerArc.material.color.setHSL(0.33 * frac, 0.6, 0.65);
    super.render();
  }

  // ======================================================================
  _buildBoard() {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), new THREE.MeshBasicMaterial({ color: BOARD_GREEN }));
    board.position.set(this.width / 2, this.height / 2, -1);
    this.scene.add(board);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.8 });
    const frameThickness = 14;
    [
      [this.width / 2, this.height - frameThickness / 2, this.width, frameThickness],
      [this.width / 2, frameThickness / 2, this.width, frameThickness],
      [frameThickness / 2, this.height / 2, frameThickness, this.height],
      [this.width - frameThickness / 2, this.height / 2, frameThickness, this.height],
    ].forEach(([x, y, w, h]) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), frameMat);
      mesh.position.set(x, y, 0);
      this.scene.add(mesh);
    });
  }

  _buildTimerArc() {
    const geo = new THREE.PlaneGeometry(this.width * 0.6, 8);
    geo.translate(this.width * 0.3, 0, 0);
    this.timerArc = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: CHALK, toneMapped: false }));
    this.timerArc.position.set(this.width * 0.2, this.height - 40, 0.5);
    this.scene.add(this.timerArc);
  }

  _buildProblemTexture(text) {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size / 2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${new THREE.Color(CHALK).getHexString()}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${size * 0.16}px "Comic Sans MS", cursive`;
    ctx.fillText(text, size / 2, size / 4);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /** Meshes use the shared problemGeo/optionGeo — only their per-instance material+texture need disposing. */
  _clearProblem() {
    if (this.problemMesh) {
      this.problemMesh.material.map.dispose();
      this.problemMesh.material.dispose();
      this.scene.remove(this.problemMesh);
    }
    this.choices.forEach((o) => {
      o.mesh.material.map.dispose();
      o.mesh.material.dispose();
      this.scene.remove(o.mesh);
    });
    this.choices = [];
  }

  _nextProblem() {
    this._clearProblem();
    this.timeLeft = ROUND_TIME;

    const ops = ['+', '−', '×'];
    const op = ops[Math.floor(Math.random() * ops.length)];
    let a, b, answer;
    if (op === '+') { a = 2 + Math.floor(Math.random() * 40); b = 2 + Math.floor(Math.random() * 40); answer = a + b; }
    else if (op === '−') { a = 10 + Math.floor(Math.random() * 40); b = 2 + Math.floor(Math.random() * a); answer = a - b; }
    else { a = 2 + Math.floor(Math.random() * 12); b = 2 + Math.floor(Math.random() * 12); answer = a * b; }

    const problemTex = this._buildProblemTexture(`${a} ${op} ${b} = ?`);
    this.problemMesh = new THREE.Mesh(this.problemGeo, new THREE.MeshBasicMaterial({ map: problemTex, transparent: true }));
    this.problemMesh.position.set(this.width / 2, this.height * 0.68, 0.5);
    this.scene.add(this.problemMesh);

    const choices = new Set([answer]);
    while (choices.size < OPTION_COUNT) {
      const delta = Math.floor(Math.random() * 10) - 5;
      const candidate = answer + (delta === 0 ? 1 : delta);
      if (candidate >= 0) choices.add(candidate);
    }
    const shuffled = [...choices].sort(() => Math.random() - 0.5);

    const w = this.width * 0.42, h = this.height * 0.16;
    const positions = [
      [this.width * 0.28, this.height * 0.32], [this.width * 0.72, this.height * 0.32],
      [this.width * 0.28, this.height * 0.12], [this.width * 0.72, this.height * 0.12],
    ];
    shuffled.forEach((value, i) => {
      const tex = this._buildProblemTexture(String(value));
      const mesh = new THREE.Mesh(this.optionGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      mesh.position.set(positions[i][0], positions[i][1], 0.5);
      this.scene.add(mesh);
      this.choices.push({ value, x: positions[i][0], y: positions[i][1], w, h, mesh });
    });

    this.correctAnswer = answer;
  }

  _answer(value) {
    if (value === this.correctAnswer) {
      this.addScore(10 + Math.floor(this.timeLeft * 5));
      this._nextProblem();
    } else {
      this.loseLife();
      if (!this.isGameOver) this._nextProblem();
    }
  }
}

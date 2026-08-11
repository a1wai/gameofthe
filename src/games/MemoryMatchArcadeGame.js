import * as THREE from 'three';
import { BaseGame } from '../core/BaseGame.js';

const COLS = 6;
const ROWS = 4;
const SYMBOLS = ['♠', '♥', '♦', '♣', '★', '☾', '☀', '❀', '♞', '♛', '⚜', '☘'];
const CARD_BACK = 0x8a1a2a;
const CARD_FRONT = 0xf2e6c8;
const FELT = 0x1c4a30;
const FLIP_DURATION = 0.2;
const MISMATCH_DELAY = 0.7;

/**
 * Game 41 — Memory Match Arcade: a green felt card table, ornate
 * burgundy card backs, cream faces with inked suit symbols. Flip two
 * at a time, find every pair.
 */
export class MemoryMatchArcadeGame extends BaseGame {
  init() {
    this.useOrthoWorld();
    this._buildTable();

    this.cardW = Math.min(this.width / (COLS + 1), this.height / (ROWS + 1));
    this.gap = this.cardW * 0.12;
    const totalW = COLS * (this.cardW + this.gap) - this.gap;
    const totalH = ROWS * (this.cardW + this.gap) - this.gap;
    this.originX = (this.width - totalW) / 2;
    this.originY = (this.height - totalH) / 2;

    this.backTexture = this._createBackTexture();
    this.cards = this._buildCards();
    this.flipped = [];
    this.lockInput = false;
    this.matches = 0;

    this.setScore(0);
    this.lives = 0; // untimed puzzle — no lives concept

    this.scene.add(new THREE.AmbientLight(0xffffff, 1));
  }

  onPointerDown(pos) {
    if (this.lockInput) return;
    const col = Math.floor((pos.x - this.originX) / (this.cardW + this.gap));
    const row = Math.floor((pos.y - this.originY) / (this.cardW + this.gap));
    const card = this.cards.find((c) => c.col === col && c.row === row);
    if (!card || card.matched || card.faceUp || this.flipped.includes(card)) return;

    card.faceUp = true;
    card.flipT = 0;
    this.flipped.push(card);

    if (this.flipped.length === 2) {
      this.lockInput = true;
      // Wait for the flip animation to finish turning the second card
      // face-up before judging the pair.
      this.pendingAction = 'judge';
      this.actionTimer = FLIP_DURATION;
    }
  }

  update(dt) {
    this.cards.forEach((c) => {
      const target = c.faceUp ? 1 : 0;
      c.flipT += (target - c.flipT > 0 ? 1 : -1) * dt / FLIP_DURATION;
      c.flipT = Math.max(0, Math.min(1, c.flipT));
    });

    if (this.pendingAction) {
      this.actionTimer -= dt;
      if (this.actionTimer <= 0) {
        if (this.pendingAction === 'judge') this._judgePair();
        else if (this.pendingAction === 'unflip') this._unflipMismatch();
      }
    }
  }

  render() {
    this.cards.forEach((c) => {
      const scaleX = Math.abs(1 - c.flipT * 2);
      const showFront = c.flipT > 0.5;
      c.frontMesh.scale.x = Math.max(0.02, scaleX);
      c.backMesh.scale.x = Math.max(0.02, scaleX);
      c.frontMesh.visible = showFront;
      c.backMesh.visible = !showFront;
    });
    super.render();
  }

  // ======================================================================
  _buildTable() {
    const feltTex = this._createFeltTexture();
    const felt = new THREE.Mesh(new THREE.PlaneGeometry(this.width, this.height), new THREE.MeshBasicMaterial({ map: feltTex }));
    felt.position.set(this.width / 2, this.height / 2, -1);
    this.scene.add(felt);
  }

  _createFeltTexture() {
    const size = 32;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${new THREE.Color(FELT).getHexString()}`;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    for (let i = 0; i < 40; i++) ctx.fillRect(Math.random() * size, Math.random() * size, 1, 1);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(this.width / 64, this.height / 64);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createBackTexture() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${new THREE.Color(CARD_BACK).getHexString()}`;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,215,150,0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, size - 16, size - 16);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.28, 0, Math.PI * 2);
    ctx.stroke();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createFrontTexture(symbol) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = `#${new THREE.Color(CARD_FRONT).getHexString()}`;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(90,20,30,0.5)';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, size - 16, size - 16);
    ctx.fillStyle = '#5a1a24';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${size * 0.5}px Georgia, serif`;
    ctx.fillText(symbol, size / 2, size / 2 + 4);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _buildCards() {
    const symbols = SYMBOLS.slice(0, (COLS * ROWS) / 2);
    const deck = [...symbols, ...symbols].sort(() => Math.random() - 0.5);
    const geo = new THREE.PlaneGeometry(this.cardW - this.gap, this.cardW - this.gap);
    // Two stacked meshes (front/back) per card, toggled by visibility,
    // rather than swapping one material's `.map` at runtime — that way
    // every texture stays attached to the scene graph and gets disposed
    // automatically along with everything else on restart/destroy.
    const backMat = new THREE.MeshBasicMaterial({ map: this.backTexture });
    const cards = [];
    let i = 0;
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++, i++) {
        const x = this.originX + col * (this.cardW + this.gap) + this.cardW / 2;
        const y = this.originY + row * (this.cardW + this.gap) + this.cardW / 2;

        const backMesh = new THREE.Mesh(geo, backMat);
        backMesh.position.set(x, y, 0);
        this.scene.add(backMesh);

        const frontTexture = this._createFrontTexture(deck[i]);
        const frontMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: frontTexture }));
        frontMesh.position.set(x, y, 0.01);
        frontMesh.visible = false;
        this.scene.add(frontMesh);

        cards.push({ col, row, symbol: deck[i], frontMesh, backMesh, faceUp: false, flipT: 0, matched: false });
      }
    }
    return cards;
  }

  _judgePair() {
    const [a, b] = this.flipped;
    if (a.symbol === b.symbol) {
      a.matched = b.matched = true;
      this.matches += 1;
      this.addScore(20);
      this.flipped = [];
      this.lockInput = false;
      this.pendingAction = null;
      if (this.matches === (COLS * ROWS) / 2) this.gameOver();
    } else {
      // Leave both face-up for a beat so the player can register the
      // mismatch, then flip them back down.
      this.pendingAction = 'unflip';
      this.actionTimer = MISMATCH_DELAY;
    }
  }

  _unflipMismatch() {
    this.flipped.forEach((c) => { c.faceUp = false; });
    this.flipped = [];
    this.lockInput = false;
    this.pendingAction = null;
  }
}

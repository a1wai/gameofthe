import * as THREE from 'three';
import { getCategoryColor } from '../games/GameRegistry.js';

const CARD_W = 3.0;
const CARD_H = 1.9;
const CARD_DEPTH = 0.12;

/**
 * Cabinet — a single floating holographic game card in the 3D hub.
 * Wraps a Three.js Group with:
 *   - an emissive frame (glows brighter on hover, dims when filtered out)
 *   - a canvas-texture "screen" showing the game title / category / status
 *   - a soft additive glow sprite behind it for the bloom pass to pick up
 *   - gentle idle bobbing + rotation for a "floating in space" feel
 */
export class Cabinet {
  /**
   * @param {import('../games/GameRegistry.js').GAME_REGISTRY[number]} gameData
   */
  constructor(gameData) {
    this.data = gameData;
    this.color = new THREE.Color(getCategoryColor(gameData.category));
    this.implemented = gameData.gameClass !== null;

    this.group = new THREE.Group();
    this.group.name = `cabinet-${gameData.id}`;

    this._hover = 0;       // 0..1 animated hover amount
    this._targetHover = 0;
    this._dim = 0;         // 0..1 animated "filtered out" dim amount
    this._targetDim = 0;
    this._bobPhase = Math.random() * Math.PI * 2;
    this._bobSpeed = 0.6 + Math.random() * 0.3;
    this.baseScale = 1;

    this._buildFrame();
    this._buildScreen();
    this._buildGlow();

    // Tag every interactive mesh with the game id so the hub raycaster
    // can resolve a hit straight back to this cabinet.
    this.group.traverse((obj) => {
      if (obj.isMesh) obj.userData.gameId = gameData.id;
    });
  }

  _buildFrame() {
    const geo = new THREE.BoxGeometry(CARD_W + 0.18, CARD_H + 0.18, CARD_DEPTH);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0c0b1e,
      emissive: this.color,
      emissiveIntensity: 0.5,
      roughness: 0.35,
      metalness: 0.6,
    });
    this.frameMesh = new THREE.Mesh(geo, mat);
    this.frameMesh.position.z = -0.02;
    this.group.add(this.frameMesh);

    // crisp glowing edge outline
    const edges = new THREE.EdgesGeometry(geo);
    const lineMat = new THREE.LineBasicMaterial({ color: this.color, transparent: true, opacity: 0.9 });
    this.edgeLines = new THREE.LineSegments(edges, lineMat);
    this.edgeLines.position.copy(this.frameMesh.position);
    this.group.add(this.edgeLines);
  }

  _buildScreen() {
    this.texture = this._createScreenTexture();
    const geo = new THREE.PlaneGeometry(CARD_W, CARD_H);
    const mat = new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false });
    this.screenMesh = new THREE.Mesh(geo, mat);
    this.screenMesh.position.z = 0.05;
    this.group.add(this.screenMesh);
  }

  _buildGlow() {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: Cabinet.glowTexture(),
      color: this.color,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    sprite.scale.set(CARD_W * 2.2, CARD_H * 2.2, 1);
    sprite.position.z = -0.15;
    this.group.add(sprite);
    this.glowSprite = sprite;
  }

  /** Renders the card's title/category/status onto a canvas -> texture. */
  _createScreenTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 324;
    const ctx = canvas.getContext('2d');
    const c = `#${this.color.getHexString()}`;

    // background
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#0a0918');
    grad.addColorStop(1, '#141130');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // border glow
    ctx.strokeStyle = c;
    ctx.lineWidth = 6;
    ctx.shadowColor = c;
    ctx.shadowBlur = 24;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
    ctx.shadowBlur = 0;

    // scanlines for CRT feel
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let y = 0; y < canvas.height; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // category chip
    ctx.font = '600 20px Rajdhani, sans-serif';
    ctx.fillStyle = c;
    ctx.textAlign = 'left';
    ctx.fillText(this.data.category.replace('-', ' ').toUpperCase(), 30, 54);

    // id badge
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '600 18px Rajdhani, sans-serif';
    ctx.fillText(`#${String(this.data.id).padStart(2, '0')}`, canvas.width - 28, 54);

    // title (wrapped)
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eef1ff';
    ctx.font = '900 40px Orbitron, sans-serif';
    ctx.shadowColor = c;
    ctx.shadowBlur = 14;
    this._wrapText(ctx, this.data.title.toUpperCase(), canvas.width / 2, 150, 440, 46);
    ctx.shadowBlur = 0;

    // status
    ctx.font = '700 18px Rajdhani, sans-serif';
    if (this.implemented) {
      ctx.fillStyle = '#39ff88';
      ctx.fillText('▶ PRESS TO PLAY', canvas.width / 2, canvas.height - 34);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillText('COMING SOON', canvas.width / 2, canvas.height - 34);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  _wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = text.split(' ');
    let line = '';
    const lines = [];
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    lines.push(line);
    const startY = y - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((l, i) => ctx.fillText(l, x, startY + i * lineHeight));
  }

  /** Shared radial-gradient sprite texture used for card & particle glows. */
  static glowTexture() {
    if (Cabinet.__glowTex) return Cabinet.__glowTex;
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    Cabinet.__glowTex = new THREE.CanvasTexture(canvas);
    return Cabinet.__glowTex;
  }

  // =====================================================================
  // Public API used by HubScene
  // =====================================================================

  setHovered(isHovered) {
    this._targetHover = isHovered ? 1 : 0;
  }

  /** visible: false dims + shrinks the card when it doesn't match the active filter. */
  setFiltered(visible) {
    this._targetDim = visible ? 0 : 1;
  }

  update(dt, elapsed) {
    // smooth hover/dim interpolation
    this._hover += (this._targetHover - this._hover) * Math.min(1, dt * 8);
    this._dim += (this._targetDim - this._dim) * Math.min(1, dt * 6);

    // idle bob + slow yaw
    const bob = Math.sin(elapsed * this._bobSpeed + this._bobPhase) * 0.12;
    this.group.position.y = this._baseY + bob + this._hover * 0.15;

    const scale = this.baseScale * (1 + this._hover * 0.12) * (1 - this._dim * 0.35);
    this.group.scale.setScalar(scale);

    const opacity = 1 - this._dim * 0.85;
    this.frameMesh.material.emissiveIntensity = 0.5 + this._hover * 1.4;
    this.edgeLines.material.opacity = 0.9 * opacity;
    this.screenMesh.material.opacity = opacity;
    this.screenMesh.material.transparent = this._dim > 0;
    this.glowSprite.material.opacity = (0.55 + this._hover * 0.5) * opacity;

    this.group.visible = opacity > 0.02;
  }

  /** Sets the resting position (called once at layout time) and faces the card toward `lookTarget`. */
  placeAt(position, lookTarget) {
    this.group.position.copy(position);
    this._baseY = position.y;
    // For a plain Object3D (not a Camera/Light), lookAt() orients local +Z
    // — which is this card's screen-facing normal — directly at the target.
    this.group.lookAt(lookTarget);
  }

  /** World-space position of the screen surface (used to aim the GSAP camera zoom-in). */
  getScreenWorldPosition(target = new THREE.Vector3()) {
    this.screenMesh.getWorldPosition(target);
    return target;
  }

  /** World-space outward-facing normal of the screen (points toward the viewer). */
  getScreenWorldNormal(target = new THREE.Vector3()) {
    return this.screenMesh.getWorldDirection(target); // +Z in world space (see placeAt note)
  }

  dispose() {
    this.texture.dispose();
    this.frameMesh.geometry.dispose();
    this.frameMesh.material.dispose();
    this.edgeLines.geometry.dispose();
    this.edgeLines.material.dispose();
    this.screenMesh.geometry.dispose();
    this.screenMesh.material.dispose();
    this.glowSprite.material.dispose();
  }
}

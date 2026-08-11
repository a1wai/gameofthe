import * as THREE from 'three';
import { getCategoryColor } from '../games/GameRegistry.js';

const CARD_W = 3.0;
const CARD_H = 1.9;
const CARD_DEPTH = 0.14;

/**
 * Cabinet — a single floating arcade-marquee card in the 3D hub.
 * Wraps a Three.js Group with:
 *   - a mahogany wood-panel frame with brass corner trim
 *   - a canvas-texture "screen" (title / category / status) behind glass
 *   - a warm amber marquee light strip that provides the only real glow
 *     (bloom picks this up softly instead of the whole card)
 *   - gentle idle bobbing for a "floating" feel
 */
export class Cabinet {
  /**
   * @param {import('../games/GameRegistry.js').GAME_REGISTRY[number]} gameData
   */
  constructor(gameData) {
    this.data = gameData;
    this.categoryColor = new THREE.Color(getCategoryColor(gameData.category));
    this.implemented = gameData.gameClass !== null;

    this.group = new THREE.Group();
    this.group.name = `cabinet-${gameData.id}`;

    this._hover = 0;
    this._targetHover = 0;
    this._dim = 0;
    this._targetDim = 0;
    this._bobPhase = Math.random() * Math.PI * 2;
    this._bobSpeed = 0.6 + Math.random() * 0.3;
    this.baseScale = 1;

    this._buildFrame();
    this._buildScreen();
    this._buildMarquee();
    this._buildGlow();

    // Tag every interactive mesh with the game id so the hub raycaster
    // can resolve a hit straight back to this cabinet.
    this.group.traverse((obj) => {
      if (obj.isMesh) obj.userData.gameId = gameData.id;
    });
  }

  _buildFrame() {
    const geo = new THREE.BoxGeometry(CARD_W + 0.2, CARD_H + 0.2, CARD_DEPTH);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x5c3a20, // mahogany wood panel
      roughness: 0.75,
      metalness: 0.05,
    });
    this.frameMesh = new THREE.Mesh(geo, mat);
    this.frameMesh.position.z = -0.03;
    this.group.add(this.frameMesh);

    // brass corner trim — four small angled brackets, the only metallic accent
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.35, metalness: 0.85 });
    const cornerGeo = new THREE.BoxGeometry(0.22, 0.22, CARD_DEPTH + 0.02);
    const halfW = (CARD_W + 0.2) / 2 - 0.11;
    const halfH = (CARD_H + 0.2) / 2 - 0.11;
    this.corners = [];
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sy]) => {
      const corner = new THREE.Mesh(cornerGeo, brassMat);
      corner.position.set(sx * halfW, sy * halfH, -0.02);
      this.group.add(corner);
      this.corners.push(corner);
    });
  }

  _buildScreen() {
    this.texture = this._createScreenTexture();
    const geo = new THREE.PlaneGeometry(CARD_W - 0.24, CARD_H - 0.5);
    const mat = new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false });
    this.screenMesh = new THREE.Mesh(geo, mat);
    this.screenMesh.position.set(0, -0.18, 0.06);
    this.group.add(this.screenMesh);
  }

  /** A thin emissive strip along the top of the cabinet — the marquee light. */
  _buildMarquee() {
    const geo = new THREE.BoxGeometry(CARD_W - 0.1, 0.22, 0.08);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x1a1006,
      emissive: 0xffb35c,
      emissiveIntensity: 0.9,
      roughness: 0.4,
      metalness: 0.1,
    });
    this.marquee = new THREE.Mesh(geo, mat);
    this.marquee.position.set(0, CARD_H / 2 - 0.05, 0.07);
    this.group.add(this.marquee);

    // a small colored indicator light beneath the marquee, tinted per category —
    // the only strong hit of category color left on the cabinet.
    const dotGeo = new THREE.CircleGeometry(0.06, 16);
    const dotMat = new THREE.MeshBasicMaterial({ color: this.categoryColor, toneMapped: false });
    this.indicatorDot = new THREE.Mesh(dotGeo, dotMat);
    this.indicatorDot.position.set(-(CARD_W / 2 - 0.22), CARD_H / 2 - 0.35, 0.07);
    this.group.add(this.indicatorDot);
  }

  _buildGlow() {
    // Soft warm bleed behind the marquee strip only — subtle, not a full-card halo.
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: Cabinet.glowTexture(),
      color: 0xffb35c,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    sprite.scale.set(CARD_W * 1.1, 0.7, 1);
    sprite.position.set(0, CARD_H / 2 - 0.05, -0.05);
    this.group.add(sprite);
    this.glowSprite = sprite;
  }

  /** Renders the card's title/category/status onto a canvas -> texture. */
  _createScreenTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 280;
    const ctx = canvas.getContext('2d');
    const catColor = `#${this.categoryColor.getHexString()}`;

    // dark glass screen background
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#241a10');
    grad.addColorStop(1, '#150e08');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // brass bezel line
    ctx.strokeStyle = '#c9a24b';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);

    // category label
    ctx.font = '600 18px Rajdhani, sans-serif';
    ctx.fillStyle = catColor;
    ctx.textAlign = 'left';
    ctx.fillText(this.data.category.replace('-', ' ').toUpperCase(), 26, 46);

    // id badge
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(243, 230, 200, 0.5)';
    ctx.font = '600 16px Rajdhani, sans-serif';
    ctx.fillText(`#${String(this.data.id).padStart(2, '0')}`, canvas.width - 24, 46);

    // title (wrapped) — warm cream, no neon glow
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f3e6c8';
    ctx.font = '700 36px Bungee, sans-serif';
    this._wrapText(ctx, this.data.title.toUpperCase(), canvas.width / 2, 130, 440, 42);

    // status
    ctx.font = '700 17px Rajdhani, sans-serif';
    if (this.implemented) {
      ctx.fillStyle = '#8fae5c';
      ctx.fillText('▶ PRESS TO PLAY', canvas.width / 2, canvas.height - 28);
    } else {
      ctx.fillStyle = 'rgba(243, 230, 200, 0.4)';
      ctx.fillText('COMING SOON', canvas.width / 2, canvas.height - 28);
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

  /** Shared radial-gradient sprite texture used for glow bleed & dust particles. */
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
    this._hover += (this._targetHover - this._hover) * Math.min(1, dt * 8);
    this._dim += (this._targetDim - this._dim) * Math.min(1, dt * 6);

    // idle bob
    const bob = Math.sin(elapsed * this._bobSpeed + this._bobPhase) * 0.1;
    this.group.position.y = this._baseY + bob + this._hover * 0.12;

    const scale = this.baseScale * (1 + this._hover * 0.1) * (1 - this._dim * 0.35);
    this.group.scale.setScalar(scale);

    const opacity = 1 - this._dim * 0.85;
    this.marquee.material.emissiveIntensity = 0.9 + this._hover * 1.1;
    this.screenMesh.material.opacity = opacity;
    this.screenMesh.material.transparent = this._dim > 0;
    this.glowSprite.material.opacity = (0.35 + this._hover * 0.4) * opacity;
    this.indicatorDot.material.opacity = opacity;
    this.indicatorDot.material.transparent = this._dim > 0;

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
    this.corners.forEach((c) => c.geometry.dispose());
    if (this.corners.length) this.corners[0].material.dispose();
    this.screenMesh.geometry.dispose();
    this.screenMesh.material.dispose();
    this.marquee.geometry.dispose();
    this.marquee.material.dispose();
    this.indicatorDot.geometry.dispose();
    this.indicatorDot.material.dispose();
    this.glowSprite.material.dispose();
  }
}

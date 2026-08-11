import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import gsap from 'gsap';
import { Cabinet } from './Cabinet.js';
import { GAME_REGISTRY } from '../games/GameRegistry.js';

const COLS = 10;
const ROWS = 5; // one row per category block of 10 ids
const ARC_SPAN = Math.PI * 0.78;
const BASE_RADIUS = 12.5;
const RADIUS_STEP = 3.3;
const ROW_HEIGHT = 1.85;

const HUB_CAMERA_POS = new THREE.Vector3(0, 9, 24);
const HUB_CAMERA_TARGET = new THREE.Vector3(0, 6, -2);

/**
 * HubScene — the full 3D arcade hub: renderer, camera, lights, particle
 * field, the amphitheater of floating game cabinets, hover/click
 * raycasting, GSAP camera zoom-in/out, and bloom post-processing.
 *
 * Emits (via `.on(event, cb)`):
 *   'ready'                     — first frame is about to render
 *   'cabinet:enter' (gameData)  — zoom-in finished, caller should open the game modal
 *   'cabinet:comingsoon' (gameData) — user clicked an unimplemented cabinet
 *   'filter:count' (n)          — number of cabinets currently matching the active filter
 */
export class HubScene {
  constructor(canvas) {
    this.canvas = canvas;
    this._listeners = new Map();

    this.clock = new THREE.Clock();
    this.cabinets = [];
    this.cabinetsById = new Map();
    this.isZoomed = false;
    this._activeCabinet = null;

    this._initRenderer();
    this._initScene();
    this._initLights();
    this._initFloor();
    this._initParticles();
    this._initCabinets();
    this._initPostFX();
    this._initControls();
    this._initInteraction();
    this._initResize();
  }

  on(event, cb) {
    if (!this._listeners.has(event)) this._listeners.set(event, []);
    this._listeners.get(event).push(cb);
  }

  _emit(event, payload) {
    (this._listeners.get(event) || []).forEach((cb) => cb(payload));
  }

  // =====================================================================
  // Setup
  // =====================================================================

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x150f0a);
    this.scene.fog = new THREE.FogExp2(0x150f0a, 0.024);

    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 200);
    this.camera.position.copy(HUB_CAMERA_POS);
    this.camera.lookAt(HUB_CAMERA_TARGET);
  }

  _initLights() {
    // Warm, dim ambience — like a low-lit arcade hall, not a color-washed club.
    this.scene.add(new THREE.AmbientLight(0x4a3826, 0.6));
    this.scene.add(new THREE.HemisphereLight(0x6b5236, 0x120c07, 0.35));

    // Three hanging incandescent pendant lamps, gently swaying overhead —
    // replaces the old roaming neon color washes with a believable warm
    // light source (each has a small emissive bulb mesh so the source reads).
    this.pendantLights = [
      this._createPendantLamp(-9, 11, 4),
      this._createPendantLamp(9, 12, -8),
      this._createPendantLamp(0, 15, -22),
    ];
    this.pendantLights.forEach(({ light, bulb }) => {
      this.scene.add(light);
      this.scene.add(bulb);
    });
  }

  _createPendantLamp(x, y, z) {
    const light = new THREE.PointLight(0xffb35c, 14, 34, 2);
    light.position.set(x, y, z);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffdca0, toneMapped: false })
    );
    bulb.position.copy(light.position);

    return { light, bulb, baseX: x, baseZ: z };
  }

  _initFloor() {
    const carpetTexture = this._createCarpetTexture();
    const floorMat = new THREE.MeshStandardMaterial({ map: carpetTexture, roughness: 0.95, metalness: 0 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.42;
    this.scene.add(floor);

    // thin brass floor trim ringing the cabinet amphitheater
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(BASE_RADIUS - 0.15, BASE_RADIUS, 64),
      new THREE.MeshStandardMaterial({ color: 0xc9a24b, roughness: 0.4, metalness: 0.8, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, -0.41, BASE_RADIUS * 0.55);
    this.scene.add(ring);
  }

  /** A small tileable maroon/brass diamond-pattern carpet, classic arcade-hall style. */
  _createCarpetTexture() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#3a1f17';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#5c2f22';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0); ctx.lineTo(size, size / 2);
    ctx.lineTo(size / 2, size); ctx.lineTo(0, size / 2);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#b98a3e';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 5, 0, Math.PI * 2);
    ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(28, 28);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  _initParticles() {
    // Soft dust motes drifting in the lamp light, instead of neon-cyan smoke.
    const COUNT = 260;
    const positions = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      positions[i * 3] = THREE.MathUtils.randFloatSpread(70);
      positions[i * 3 + 1] = THREE.MathUtils.randFloat(-1, 20);
      positions[i * 3 + 2] = THREE.MathUtils.randFloatSpread(70);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.09,
      map: Cabinet.glowTexture(),
      color: 0xe8c896,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.particles = new THREE.Points(geo, mat);
    this.scene.add(this.particles);
  }

  _initCabinets() {
    GAME_REGISTRY.forEach((data, index) => {
      const col = index % COLS;
      const row = Math.floor(index / COLS);

      const angle = -ARC_SPAN / 2 + (col / (COLS - 1)) * ARC_SPAN;
      const radius = BASE_RADIUS + row * RADIUS_STEP;
      const x = Math.sin(angle) * radius;
      const z = -Math.cos(angle) * radius + BASE_RADIUS * 0.55;
      const y = 1.2 + row * ROW_HEIGHT;

      const cabinet = new Cabinet(data);
      cabinet.placeAt(new THREE.Vector3(x, y, z), new THREE.Vector3(0, y - 0.4, z + radius));
      this.scene.add(cabinet.group);

      this.cabinets.push(cabinet);
      this.cabinetsById.set(data.id, cabinet);
    });

    this._interactiveMeshes = this.cabinets.map((c) => c.screenMesh);
  }

  _initPostFX() {
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    // Subtle now — only the marquee lights and pendant bulbs should bloom,
    // not the whole hall (that was the "everything glows neon" look).
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.4,    // strength
      0.4,    // radius
      0.65    // threshold
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  _initControls() {
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(HUB_CAMERA_TARGET);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 8;
    this.controls.maxDistance = 34;
    this.controls.minPolarAngle = Math.PI * 0.15;
    this.controls.maxPolarAngle = Math.PI * 0.5;
    this.controls.enablePan = false;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.35;
    this.controls.update();

    // Auto-rotate is just idle ambience — kill it the instant the user shows
    // any intent to interact, otherwise a drifting camera fights their aim.
    const stopAutoRotate = () => { this.controls.autoRotate = false; };
    this.canvas.addEventListener('pointerdown', stopAutoRotate, { once: true });
    this.canvas.addEventListener('pointermove', stopAutoRotate, { once: true });
  }

  _initInteraction() {
    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2(-10, -10);
    this._hoveredCabinet = null;

    this._onPointerMove = (e) => {
      this._setPointerNDC(e.clientX, e.clientY);
    };
    // Re-raycast at the click point itself (not just the last hover position)
    // so touch taps — which fire pointerdown without a prior pointermove — still work.
    this._onPointerDown = (e) => {
      this._setPointerNDC(e.clientX, e.clientY);
      this._handleClick();
    };

    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
  }

  _setPointerNDC(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  _initResize() {
    this._onResize = () => {
      const w = window.innerWidth, h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
      this.bloomPass.setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);
  }

  // =====================================================================
  // Interaction
  // =====================================================================

  /** Raycasts the current pointerNDC against every cabinet screen; returns the Cabinet hit, or null. */
  _pickCabinet() {
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this._interactiveMeshes, false);
    const gameId = hits[0]?.object.userData.gameId;
    return gameId != null ? this.cabinetsById.get(gameId) : null;
  }

  _updateHover() {
    if (this.isZoomed) return;

    const hit = this._pickCabinet();
    if (hit !== this._hoveredCabinet) {
      this._hoveredCabinet?.setHovered(false);
      hit?.setHovered(true);
      this._hoveredCabinet = hit;
      this.canvas.classList.toggle('is-hovering', !!hit);
    }
  }

  _handleClick() {
    if (this.isZoomed) return;
    // Raycast fresh at the click position rather than trusting the last
    // frame's hover state, since touch taps skip pointermove entirely.
    const cabinet = this._pickCabinet();
    if (!cabinet) return;

    if (!cabinet.implemented) {
      this._pulseCabinet(cabinet);
      this._emit('cabinet:comingsoon', cabinet.data);
      return;
    }

    this.flyToCabinet(cabinet);
  }

  _pulseCabinet(cabinet) {
    gsap.timeline()
      .to(cabinet.group.scale, { x: '+=0.18', y: '+=0.18', z: '+=0.18', duration: 0.15, ease: 'power2.out' })
      .to(cabinet.group.scale, { x: cabinet.baseScale, y: cabinet.baseScale, z: cabinet.baseScale, duration: 0.35, ease: 'elastic.out(1, 0.4)' });
  }

  // =====================================================================
  // Camera fly-in / fly-out (GSAP)
  // =====================================================================

  flyToCabinet(cabinet) {
    this.isZoomed = true;
    this._activeCabinet = cabinet;
    this.controls.enabled = false;
    this.canvas.classList.remove('is-hovering');

    const screenPos = cabinet.getScreenWorldPosition();
    const normal = cabinet.getScreenWorldNormal();
    const camTarget = screenPos.clone().addScaledVector(normal, 2.6);
    camTarget.y += 0.05;

    const proxy = { ...this.camera.position };
    const lookProxy = this.controls.target.clone();

    gsap.timeline({
      defaults: { duration: 1.15, ease: 'power3.inOut' },
      onUpdate: () => this.camera.lookAt(lookProxy),
      onComplete: () => {
        // The modal is about to cover the whole viewport — stop paying for a
        // full 3D render (incl. the bloom composer pass) every frame while
        // it's hidden behind it, so the 2D game canvas gets the main thread.
        this.pauseRendering();
        this._emit('cabinet:enter', cabinet.data);
      },
    })
      .to(this.camera.position, { x: camTarget.x, y: camTarget.y, z: camTarget.z }, 0)
      .to(lookProxy, { x: screenPos.x, y: screenPos.y, z: screenPos.z }, 0);
  }

  /** Called by the UI layer when the game modal is closed. */
  returnToHub() {
    if (!this.isZoomed) return;
    this.isZoomed = false;
    this.resumeRendering();

    // Start the look-target tween from wherever the camera was actually
    // pointed (the active cabinet's screen), not the stale hub target,
    // so the pull-back reads as one continuous motion instead of a snap.
    const currentLook = this._activeCabinet ? this._activeCabinet.getScreenWorldPosition() : this.controls.target.clone();
    const lookProxy = { x: currentLook.x, y: currentLook.y, z: currentLook.z };
    this._activeCabinet = null;

    gsap.timeline({
      defaults: { duration: 1.1, ease: 'power3.inOut' },
      onUpdate: () => this.camera.lookAt(lookProxy.x, lookProxy.y, lookProxy.z),
      onComplete: () => {
        this.controls.enabled = true;
        this.controls.target.set(lookProxy.x, lookProxy.y, lookProxy.z);
        this.controls.update();
      },
    })
      .to(this.camera.position, { x: HUB_CAMERA_POS.x, y: HUB_CAMERA_POS.y, z: HUB_CAMERA_POS.z }, 0)
      .to(lookProxy, { x: HUB_CAMERA_TARGET.x, y: HUB_CAMERA_TARGET.y, z: HUB_CAMERA_TARGET.z }, 0);
  }

  // =====================================================================
  // Filtering
  // =====================================================================

  setFilter({ search = '', category = 'all' } = {}) {
    const q = search.trim().toLowerCase();
    let visibleCount = 0;

    this.cabinets.forEach((cabinet) => {
      const matchesCategory = category === 'all' || cabinet.data.category === category;
      const matchesSearch = !q || cabinet.data.title.toLowerCase().includes(q);
      const visible = matchesCategory && matchesSearch;
      cabinet.setFiltered(visible);
      if (visible) visibleCount += 1;
    });

    this._emit('filter:count', visibleCount);
  }

  // =====================================================================
  // Loop
  // =====================================================================

  start() {
    this._rendering = true;
    this._emit('ready');
    this._tick();
  }

  /** Fully halts the render loop (no rAF scheduled) — used while the game modal covers the hub. */
  pauseRendering() {
    this._rendering = false;
  }

  /** Restarts the render loop after pauseRendering(). Safe to call redundantly. */
  resumeRendering() {
    if (this._rendering) return;
    this._rendering = true;
    requestAnimationFrame(this._tick);
  }

  _tick = () => {
    if (!this._rendering) return; // resumeRendering() is what kicks the chain off again
    requestAnimationFrame(this._tick);
    // clock keeps running across a pause; the dt clamp below absorbs the gap harmlessly
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    this.cabinets.forEach((c) => c.update(dt, elapsed));

    this.particles.rotation.y += dt * 0.01;

    // Pendant lamps sway gently on their cords rather than sweeping color washes.
    this.pendantLights.forEach(({ light, bulb, baseX, baseZ }, i) => {
      const sway = Math.sin(elapsed * 0.3 + i * 2.1) * 0.6;
      light.position.x = baseX + sway;
      bulb.position.x = light.position.x;
    });

    if (!this.isZoomed) this._updateHover();
    if (this.controls.enabled) this.controls.update();

    this.composer.render();
  };
}

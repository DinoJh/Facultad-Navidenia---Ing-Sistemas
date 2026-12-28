import * as THREE from 'three';
import { PostFX } from '../effects/PostFX.js';

/**
 * Núcleo del motor: renderer, escena, cámara, post-proceso y bucle principal.
 * Los sistemas/entidades se registran con `add()` y reciben `update(dt, time, engine)`.
 */
export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1800);
    this.camera.position.set(0, 12, 60);

    this.postfx = new PostFX(this.renderer, this.scene, this.camera);
    this.clock = new THREE.Clock();
    this.time = 0;
    this.updatables = [];
    this.fps = 0;
    this._fpsAcc = 0; this._fpsN = 0;
    this.onFps = null;
    this.pixelRatio = this.renderer.getPixelRatio();
    this.maxPixelRatio = this.pixelRatio;
    this.adaptive = true;
    this._lowT = 0; this._highT = 0; this.frame = 0;

    window.addEventListener('resize', () => this.resize());
  }

  /** Registra un objeto con `update` y, si tiene `group`, lo añade a la escena. */
  add(entity) {
    if (entity.group) this.scene.add(entity.group);
    if (entity.update) this.updatables.push(entity);
    return entity;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.postfx.setSize(w, h);
    this.resizeListeners?.forEach((fn) => fn(w, h));
  }

  /** Resolución dinámica: si los fps se mantienen bajos, baja la escala de render en pasos. */
  setPixelRatio(r) {
    this.pixelRatio = r;
    this.renderer.setPixelRatio(r);
    this.postfx.composer.setPixelRatio(r);
    this.resize();
  }

  _adapt(dt) {
    if (!this.adaptive || document.visibilityState !== 'visible') return;
    if (this.fps < 26 && this.pixelRatio > 0.75) this._lowT += 0.5; else this._lowT = Math.max(0, this._lowT - 0.5);
    if (this._lowT >= 3) { this._lowT = 0; this.setPixelRatio(Math.max(0.75, this.pixelRatio - 0.25)); }
    // si hay holgura sostenida, recupera nitidez
    if (this.fps > 56 && this.pixelRatio < this.maxPixelRatio) this._highT += 0.5; else this._highT = 0;
    if (this._highT >= 8) { this._highT = 0; this.setPixelRatio(Math.min(this.maxPixelRatio, this.pixelRatio + 0.25)); }
  }

  onResize(fn) { (this.resizeListeners ??= []).push(fn); }

  start() {
    this.renderer.setAnimationLoop(() => this._frame());
  }

  _frame() {
    const dt = Math.min(this.clock.getDelta(), 0.1);
    this.time += dt; this.frame++;
    for (const u of this.updatables) u.update(dt, this.time, this);
    this.postfx.render(dt, this.time);

    this._fpsAcc += dt; this._fpsN++;
    if (this._fpsAcc >= 0.5) {
      this.fps = this._fpsN / this._fpsAcc;
      this._fpsAcc = 0; this._fpsN = 0;
      this.onFps?.(this.fps);
      this._adapt(this._fpsAcc || 0.5);
    }
  }
}

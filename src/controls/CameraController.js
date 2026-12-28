import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CONFIG } from '../config.js';
import { clamp, damp } from '../utils/math.js';

const EYE = 1.65;

/** Vistas predefinidas (coordenadas de Three.js). */
export const VIEWS = [
  { key: '1', name: 'Fachada principal', pos: [8, 11, 55], target: [-1, 10, -12] },
  { key: '2', name: 'Fogata navideña (desde la plaza)', pos: [-18, 5.5, 12], target: [-40, 3, -14] },
  { key: '3', name: 'Facultad desde la fogata', pos: [-52, 2.8, -4], target: [-8, 9, 0] },
  { key: '4', name: 'Escalinata', pos: [-3.7, 1.7, 13], target: [-3.7, 7, -6] },
  { key: '5', name: 'Hall del 1er piso', pos: [-2, 5.9, -9], target: [-1, 5.7, -26] },
  { key: '6', name: 'Aula Magna', pos: [-9.6, 6.5, -15], target: [-17.5, 4.6, -20.5] },
  { key: '7', name: 'Vista aérea', pos: [70, 48, 96], target: [-2, 4, 8] },
];

/**
 * Cámara con dos modos: órbita (exterior/cine) y primera persona con colisiones.
 * Transiciones suaves entre vistas.
 */
export class CameraController {
  constructor(engine, colliders) {
    this.engine = engine;
    this.cam = engine.camera;
    this.colliders = colliders;
    this.mode = 'orbit';
    this.fly = null;

    this.orbit = new OrbitControls(this.cam, engine.canvas);
    this.orbit.enableDamping = true; this.orbit.dampingFactor = 0.06;
    this.orbit.minDistance = 3; this.orbit.maxDistance = 260;
    this.orbit.maxPolarAngle = Math.PI * 0.495;
    this.orbit.zoomSpeed = 0.8;

    // estado de caminata
    this.keys = new Set();
    this.yaw = 0; this.pitch = 0;
    this.feet = new THREE.Vector3();
    this.vy = 0; this.onGround = true;
    this.onModeChange = null;

    window.addEventListener('keydown', (e) => this._key(e, true));
    window.addEventListener('keyup', (e) => this._key(e, false));
    document.addEventListener('mousemove', (e) => this._mouse(e));
    document.addEventListener('pointerlockchange', () => {
      if (this.mode === 'walk' && document.pointerLockElement !== engine.canvas) this.setMode('orbit');
    });
    engine.canvas.addEventListener('click', () => {
      if (this.mode !== 'walk') return;
      if (!document.pointerLockElement) engine.canvas.requestPointerLock();
      else this.onClick?.();
    });

    this.goTo(VIEWS[0], 0);
  }

  _key(e, down) {
    if (e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (down) {
      if (k === 'f') this.toggleWalk();
      if (k === ' ' && this.mode === 'walk') e.preventDefault();
      if (k === 'e' && !e.repeat) this.onInteract?.();
      if (this.mode === 'walk' && this.onDigit?.(k)) { this.keys.add(k); return; }
      const v = VIEWS.find((x) => x.key === k); if (v) this.goTo(v);
    }
    down ? this.keys.add(k) : this.keys.delete(k);
    if (e.code) down ? this.keys.add(e.code) : this.keys.delete(e.code);
  }

  _mouse(e) {
    if (this.mode !== 'walk' || document.pointerLockElement !== this.engine.canvas) return;
    this.yaw -= e.movementX * 0.0022;
    this.pitch = clamp(this.pitch - e.movementY * 0.0022, -1.45, 1.45);
  }

  toggleWalk() { this.setMode(this.mode === 'walk' ? 'orbit' : 'walk'); }

  setMode(m) {
    if (m === this.mode) return;
    this.mode = m;
    if (m === 'walk') {
      this.orbit.enabled = false; this.fly = null;
      // aparecer a pie, en el punto del suelo bajo la cámara dentro de la zona permitida
      const p = this.cam.position;
      const dir = new THREE.Vector3(); this.cam.getWorldDirection(dir);
      this.yaw = Math.atan2(-dir.x, -dir.z); this.pitch = clamp(Math.asin(dir.y), -1, 1);
      this.feet.set(p.x, 0, p.z);
      this.feet.y = Math.max(0, this.colliders.groundAt(p.x, Math.max(p.y, EYE), p.z));
      this.vy = 0;
      this.engine.canvas.requestPointerLock();
    } else {
      this.orbit.enabled = true;
      if (document.pointerLockElement) document.exitPointerLock();
      const dir = new THREE.Vector3(); this.cam.getWorldDirection(dir);
      this.orbit.target.copy(this.cam.position).addScaledVector(dir, 12);
      this.orbit.update();
    }
    this.onModeChange?.(m);
  }

  /** Vuela (o teletransporta si dur=0 o en modo caminata) a una vista. */
  goTo(view, dur = 2.6) {
    const pos = new THREE.Vector3(...view.pos), tgt = new THREE.Vector3(...view.target);
    if (this.mode === 'walk') {
      this.feet.set(pos.x, 0, pos.z);
      this.feet.y = this.colliders.groundAt(pos.x, pos.y + 0.5, pos.z);
      const d = tgt.clone().sub(pos);
      this.yaw = Math.atan2(-d.x, -d.z); this.pitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -1, 1);
      return;
    }
    if (dur <= 0) {
      this.cam.position.copy(pos); this.orbit.target.copy(tgt); this.orbit.update(); return;
    }
    this.fly = { t: 0, dur, p0: this.cam.position.clone(), t0: this.orbit.target.clone(), p1: pos, t1: tgt };
    this.orbit.enabled = false;
  }

  update(dt) {
    if (this.mode === 'orbit') {
      if (this.fly) {
        const f = this.fly; f.t += dt;
        const k = clamp(f.t / f.dur, 0, 1), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        // arco ligero para que el vuelo no atraviese el suelo
        this.cam.position.lerpVectors(f.p0, f.p1, e); this.cam.position.y += Math.sin(Math.PI * e) * 6;
        this.orbit.target.lerpVectors(f.t0, f.t1, e);
        this.cam.lookAt(this.orbit.target);
        if (k >= 1) { this.fly = null; this.orbit.enabled = true; this.orbit.update(); }
      } else {
        this.orbit.update();
        if (this.cam.position.y < 0.6) this.cam.position.y = 0.6;
      }
      return;
    }
    this._walk(dt);
  }

  _walk(dt) {
    const k = this.keys;
    const run = k.has('shift') ? 1.9 : 1;
    const speed = 4.4 * run;
    const fw = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const st = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const len = Math.hypot(fw, st) || 1;
    const mx = (-sin * fw + cos * st) / len * speed * dt;
    const mz = (-cos * fw - sin * st) / len * speed * dt;
    // con pocos fps un paso puede medir casi un metro y atravesar paredes (p. ej. el espejo del ascensor):
    // se avanza en pasos cortos y se resuelven las colisiones en cada uno
    const n = Math.max(1, Math.ceil(Math.hypot(mx, mz) / 0.12));
    this.colliders.lift?.carry(this.feet);
    for (let i = 0; i < n; i++) {
      this.feet.x += mx / n; this.feet.z += mz / n;
      this.colliders.resolve(this.feet, this.feet.y);
    }
    // red de seguridad: si algo lo dejó bajo la cabina o dentro del hueco, vuelve a la cabina
    if (this.colliders.lift?.rescue(this.feet)) this.vy = 0;
    // límite del campus
    const R = CONFIG.playerLimit, r = Math.hypot(this.feet.x, this.feet.z - 20);
    if (r > R) { this.feet.x *= R / r; this.feet.z = 20 + (this.feet.z - 20) * R / r; }

    // gravedad / escalones
    const g = this.colliders.groundAt(this.feet.x, this.feet.y + 0.55, this.feet.z);
    const grounded = this.feet.y <= g + 0.02 && this.vy <= 0;
    if (grounded && (k.has(' ') || k.has('Space'))) { this.vy = 5.6; this.feet.y = g + 0.03; }
    else if (grounded) { this.feet.y = damp(this.feet.y, g, 22, dt); this.vy = 0; if (Math.abs(this.feet.y - g) < 0.002) this.feet.y = g; }
    else { this.vy -= 18 * dt; this.feet.y = Math.max(g, this.feet.y + this.vy * dt); }

    const bob = (fw || st) ? Math.sin(this.engine.time * 8 * run) * 0.025 * run : 0;
    this.cam.position.set(this.feet.x, this.feet.y + EYE + bob, this.feet.z);
    this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}

import * as THREE from 'three';

/**
 * Pasos procedurales (sin archivos de audio): ruido filtrado + un golpe grave.
 * Superficie según dónde se camina: interior (losa dura) o exterior (nieve, crujido).
 * Se activa al empezar a caminar (el primer gesto del usuario crea el AudioContext).
 */
const UP = new THREE.Vector3(0, 1, 0);

export class Footsteps {
  constructor(camera, colliders) {
    this.camera = camera; this.colliders = colliders;
    this.enabled = true;
    this.ctx = null;
    this.acc = 0; this.last = new THREE.Vector3(); this.has = false;
    this.foot = 1; this.wasGround = true; this.vyPrev = 0;
  }

  setEnabled(v) { this.enabled = v; }

  _init() {
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(ctx.destination);
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  _surface() {
    const p = this.camera.feet;
    const h = this.colliders.cast(new THREE.Vector3(p.x, p.y + 1.7, p.z), UP, 6);
    return h ? 'tile' : 'snow';
  }

  _burst(type, vol, pan) {
    const ctx = this.ctx; if (!ctx) return;
    const t = ctx.currentTime, out = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const dest = out ?? this.master; if (out) { out.pan.value = pan; out.connect(this.master); }
    const rnd = () => 0.9 + Math.random() * 0.2;
    const noise = (hz, q, kind, dur, peak, offset = 0) => {
      const s = ctx.createBufferSource(); s.buffer = this.noise;
      const f = ctx.createBiquadFilter(); f.type = kind; f.frequency.value = hz * rnd(); f.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + offset);
      g.gain.exponentialRampToValueAtTime(peak * vol, t + offset + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + dur);
      s.connect(f); f.connect(g); g.connect(dest);
      s.start(t + offset, Math.random() * 0.3, dur + 0.05);
    };
    const thump = (hz, dur, peak) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(hz * rnd(), t); o.frequency.exponentialRampToValueAtTime(hz * 0.5, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak * vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
    };
    if (type === 'tile') { noise(3200, 1.2, 'bandpass', 0.05, 0.55); noise(900, 0.8, 'bandpass', 0.09, 0.4); thump(120, 0.1, 0.55); }
    else { // nieve: crujido largo y granulado + pisada sorda
      noise(1800, 0.7, 'bandpass', 0.2, 0.55); noise(4200, 1.5, 'bandpass', 0.07, 0.3, 0.04); noise(2600, 1.2, 'bandpass', 0.06, 0.25, 0.1);
      thump(90, 0.12, 0.35);
    }
  }

  update() {
    const c = this.camera;
    if (!this.enabled || c.mode !== 'walk') { this.has = false; return; }
    if (!this.ctx) this._init();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const p = c.feet;
    const grounded = c.vy === 0;
    if (!this.has) { this.last.copy(p); this.has = true; this.acc = 0; return; }
    const dx = p.x - this.last.x, dz = p.z - this.last.z; this.last.copy(p);
    const d = Math.hypot(dx, dz);
    if (d > 1.5) { this.acc = 0; return; }               // teletransporte / ascensor
    if (grounded && !this.wasGround && this.vyPrev < -3) this._burst(this._surface(), 1.1, 0); // aterrizaje
    this.wasGround = grounded; this.vyPrev = c.vy ?? 0;
    if (!grounded) return;
    this.acc += d;
    const run = c.keys?.has('shift');
    const stride = run ? 2.3 : 1.6; // ~2,8 pasos/s caminando y ~3,6 corriendo
    if (this.acc >= stride) {
      this.acc -= stride; this.foot = -this.foot;
      this._burst(this._surface(), run ? 1.15 : 0.9, this.foot * 0.25);
    }
  }
}

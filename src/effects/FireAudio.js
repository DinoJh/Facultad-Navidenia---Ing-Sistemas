/** Sonido procedural de fogata (ruido filtrado + chasquidos aleatorios) sin archivos de audio. */
export class FireAudio {
  constructor(firePos) {
    this.firePos = firePos;
    this.ctx = null;
    this.enabled = false;
  }

  _init() {
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    this.noise = buf;
    const mk = (freq, gain, type = 'lowpass') => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      const g = ctx.createGain(); g.gain.value = gain;
      s.connect(f); f.connect(g); g.connect(this.master); s.start();
    };
    mk(500, 0.9);            // rumor del fuego
    mk(180, 0.7);            // viento grave
    this._pop();
  }

  _pop() {
    if (!this.ctx) return;
    if (this.enabled) {
      const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.noise;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1200 + Math.random() * 3500; f.Q.value = 3;
      const g = ctx.createGain(), t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * Math.random() + 0.1, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05 + Math.random() * 0.06);
      s.connect(f); f.connect(g); g.connect(this.master);
      s.start(t, Math.random() * 2, 0.2);
    }
    setTimeout(() => this._pop(), 40 + Math.random() * 260);
  }

  setEnabled(v) {
    this.enabled = v;
    if (v) { if (!this.ctx) this._init(); this.ctx.resume(); }
  }

  /** Volumen según la cercanía a la fogata. */
  update(camPos) {
    if (!this.ctx) return;
    const d = camPos.distanceTo(this.firePos);
    const vol = this.enabled ? Math.max(0, 1 - d / 90) ** 1.5 * 0.35 : 0;
    this.master.gain.setTargetAtTime(vol, this.ctx.currentTime, 0.2);
  }
}

import * as THREE from 'three';
import { fbm, Rng, clamp } from '../utils/math.js';

/**
 * Fábrica de texturas procedurales (canvas). Evita depender de imágenes externas:
 * todo el entorno exterior se genera por código.
 */
export class TextureFactory {
  static _cache = new Map();

  static _canvas(w, h = w) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  static _finish(canvas, { repeat = null, srgb = true, aniso = 8 } = {}) {
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    t.anisotropy = aniso;
    return t;
  }

  /** Genera una textura rellenando píxel a píxel con una función (x,y)->[r,g,b,a]. */
  static _paint(size, fn, opts) {
    const c = this._canvas(size);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const [r, g, b, a = 255] = fn(x / size, y / size);
        const i = (y * size + x) * 4;
        img.data[i] = clamp(r, 0, 255); img.data[i + 1] = clamp(g, 0, 255);
        img.data[i + 2] = clamp(b, 0, 255); img.data[i + 3] = clamp(a, 0, 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return this._finish(c, opts);
  }

  static _once(key, make) {
    if (!this._cache.has(key)) this._cache.set(key, make());
    return this._cache.get(key);
  }

  /** Césped nocturno con manchas de escarcha. Tileable (ruido periódico por wrap simple). */
  static grass() {
    return this._once('grass', () => this._paint(512, (u, v) => {
      const n = fbm(u * 24, v * 24, 4, 3);
      const m = fbm(u * 6, v * 6, 3, 9);
      const frost = clamp((fbm(u * 10, v * 10, 3, 21) - 0.66) * 5, 0, 1) * 0.35;
      const base = [38 + n * 38, 62 + n * 54, 40 + n * 28];
      const dry = clamp((m - 0.5) * 2, 0, 1) * 0.5;
      return [
        base[0] * (1 - dry) + 96 * dry + frost * 170,
        base[1] * (1 - dry) + 88 * dry + frost * 175,
        base[2] * (1 - dry) + 52 * dry + frost * 185,
      ];
    }, { repeat: [90, 90] }));
  }

  /** Tierra apisonada alrededor de la fogata, con alfa radial para fundirse con el césped. */
  static dirtDisc() {
    return this._once('dirtDisc', () => this._paint(512, (u, v) => {
      const dx = u - 0.5, dy = v - 0.5;
      const d = Math.hypot(dx, dy) * 2;
      const n = fbm(u * 18, v * 18, 4, 5);
      const edge = 1 - clamp((d - 0.62) / 0.38 + (n - 0.5) * 0.5, 0, 1);
      const s = 70 + n * 55;
      return [s * 1.05, s * 0.82, s * 0.6, 255 * edge];
    }));
  }

  static asphalt() {
    return this._once('asphalt', () => this._paint(512, (u, v) => {
      const n = fbm(u * 60, v * 60, 3, 2);
      const g = 44 + n * 30 + (Math.random() < 0.012 ? 40 : 0);
      return [g, g + 1, g + 4];
    }, { repeat: [10, 3] }));
  }

  /** Adoquín / losetas de la plaza. */
  static pavers() {
    return this._once('pavers', () => {
      const S = 512, c = this._canvas(S), ctx = c.getContext('2d');
      const rng = new Rng(11);
      ctx.fillStyle = '#34363f'; ctx.fillRect(0, 0, S, S);
      const n = 8, w = S / n;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const shade = 112 + rng.range(-14, 14);
        ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 10})`;
        ctx.fillRect(i * w + 2, j * w + 2, w - 4, w - 4);
      }
      return this._finish(c, { repeat: [28, 8] });
    });
  }

  static bark() {
    return this._once('bark', () => this._paint(256, (u, v) => {
      const n = fbm(u * 6, v * 40, 4, 8);
      const g = 36 + n * 56;
      return [g * 1.15, g * 0.82, g * 0.55];
    }, { repeat: [1, 1] }));
  }

  static concrete() {
    return this._once('concrete', () => this._paint(256, (u, v) => {
      const g = 120 + fbm(u * 30, v * 30, 3, 4) * 50;
      return [g, g, g + 6];
    }, { repeat: [4, 4] }));
  }

  /** Punto suave (para partículas, halos y destellos). */
  static softDot(size = 128) {
    return this._once('softDot' + size, () => {
      const c = this._canvas(size), ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, 'rgba(255,255,255,.65)');
      g.addColorStop(0.6, 'rgba(255,255,255,.15)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
      return this._finish(c, { srgb: false, aniso: 1 });
    });
  }

  /** Copo de nieve (disco con halo suave). */
  static snowflake() {
    return this._once('snowflake', () => {
      const S = 64, c = this._canvas(S), ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.45, 'rgba(255,255,255,.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      return this._finish(c, { srgb: false, aniso: 1 });
    });
  }

  /** Brizna de pasto en cruz para mechones instanciados (alfa). */
  static grassBlade() {
    return this._once('grassBlade', () => {
      const W = 128, H = 128, c = this._canvas(W, H), ctx = c.getContext('2d');
      const rng = new Rng(5);
      for (let i = 0; i < 16; i++) {
        const x = rng.range(16, W - 16), h = rng.range(60, 124), lean = rng.range(-18, 18);
        const g = 80 + rng.range(0, 60);
        ctx.strokeStyle = `rgb(${g * 0.55},${g},${g * 0.5})`;
        ctx.lineWidth = rng.range(2, 4);
        ctx.beginPath(); ctx.moveTo(x, H);
        ctx.quadraticCurveTo(x + lean * 0.3, H - h * 0.5, x + lean, H - h);
        ctx.stroke();
      }
      return this._finish(c, { aniso: 4 });
    });
  }

  /** Luna con maria y cráteres. */
  static moon() {
    return this._once('moon', () => this._paint(256, (u, v) => {
      const dx = u - 0.5, dy = v - 0.5, d = Math.hypot(dx, dy) * 2;
      if (d > 1) return [0, 0, 0, 0];
      const n = fbm(u * 7, v * 7, 5, 31);
      const crater = fbm(u * 22, v * 22, 2, 7);
      const g = 205 + (n - 0.5) * 70 - (crater > 0.66 ? 25 : 0);
      const edge = clamp((1 - d) * 12, 0, 1);
      return [g, g * 0.98, g * 0.92, 255 * edge];
    }));
  }

  /**
   * Losas de porcelanato: `n`x`n` baldosas por textura con juntas, tono por baldosa y vetas tipo mármol.
   * @param {object} o  base: [r,g,b], vein: intensidad de vetas, grout: color de junta
   */
  static slab({ n = 2, base = [226, 222, 214], vein = 0.55, grout = [150, 148, 144], seed = 1, key = 'slab' } = {}) {
    return this._once(key, () => {
      const S = 1024, c = this._canvas(S), ctx = c.getContext('2d');
      const img = ctx.createImageData(S, S), rng = new Rng(seed);
      const tone = Array.from({ length: n * n }, () => rng.range(-9, 9));
      const flip = Array.from({ length: n * n }, () => rng.range(0, 40));
      const w = S / n, gw = Math.max(2, S / n / 150);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const tx = Math.floor(x / w), ty = Math.floor(y / w), ti = ty * n + tx;
        const lx = x - tx * w, ly = y - ty * w;
        const edge = Math.min(lx, ly, w - 1 - lx, w - 1 - ly);
        let r, g, b;
        if (edge < gw) { [r, g, b] = grout; }
        else {
          const u = (x + flip[ti] * 20) / S, v = (y + flip[ti] * 13) / S;
          const warp = fbm(u * 3, v * 3, 4, seed + 5) * 6;
          const line = Math.abs(Math.sin((u * 7 + v * 4 + warp) * Math.PI));
          const veins = Math.pow(1 - line, 40) * vein * 38 + Math.pow(fbm(u * 5, v * 5, 5, seed + 9), 3) * 16;
          const bevel = edge < gw + 2 ? -12 : 0;
          const t = tone[ti] + bevel - veins + (fbm(u * 40, v * 40, 2, seed) - 0.5) * 6;
          r = base[0] + t; g = base[1] + t; b = base[2] + t + 1;
        }
        const i = (y * S + x) * 4;
        img.data[i] = clamp(r, 0, 255); img.data[i + 1] = clamp(g, 0, 255); img.data[i + 2] = clamp(b, 0, 255); img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return this._finish(c, { repeat: [1, 1], aniso: 16 });
    });
  }

  /** Charco de luz cálida para el suelo (aditivo). */
  static groundGlow() {
    return this.softDot(256);
  }
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Entity } from '../core/Entity.js';
import { CONFIG } from '../config.js';
import { Rng, fbm } from '../utils/math.js';
import { terrainHeight } from './Heightfield.js';

const ni = (g) => (g.index ? g.toNonIndexed() : g);

/** Pinta una geometría con color por vértice (degradado vertical, oscurecido abajo y nieve en caras superiores). */
function paint(geo, bottom, top, { snow = null, ao = 0.0, noise = 0.0, rng = null } = {}) {
  geo = ni(geo);
  geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal;
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  const c = new THREE.Color(), cb = new THREE.Color(bottom), ct = new THREE.Color(top), cs = snow && new THREE.Color(snow);
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    // un color por triángulo (aspecto facetado con variación)
    const t = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const k = (t - min.y) / Math.max(0.001, max.y - min.y);
    c.copy(cb).lerp(ct, k);
    const ny = (n.getY(i) + n.getY(i + 1) + n.getY(i + 2)) / 3;
    if (cs && ny > 0.5) c.lerp(cs, Math.min(1, (ny - 0.5) * 2.2) * 0.9);
    if (ao) c.multiplyScalar(1 - ao * (1 - k));
    if (noise && rng) c.multiplyScalar(1 + rng.range(-noise, noise));
    for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.deleteAttribute('uv');
  return geo;
}

function jitter(geo, amt, rng) {
  const p = geo.attributes.position, map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!map.has(k)) map.set(k, [rng.range(-amt, amt), rng.range(-amt, amt), rng.range(-amt, amt)]);
    const d = map.get(k);
    p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Cilindro inclinado entre dos puntos (ramas). */
function branch(a, b, r0, r1, seg = 6) {
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1).translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.applyQuaternion(q); g.translate(a.x, a.y, a.z);
  return g;
}

/**
 * Bosque instanciado y detallado:
 *  - pinos (8 pisos con ramas colgantes y nieve), eucaliptos con ramas y corteza descascarada,
 *    cipreses, árboles secos, arbustos, helechos, ichu (pasto andino dorado), troncos caídos, tocones y rocas.
 *  - variación de color y tamaño por instancia; balanceo por viento en el vertex shader.
 *  - sigue el relieve (ladera detrás de la facultad).
 */
export class Forest extends Entity {
  /** @param {(x:number,z:number,margin:number)=>boolean} isFree */
  constructor(isFree) {
    super('Forest');
    this.isFree = isFree;
    this.rng = new Rng(2026);
    this.trunks = [];
    this.uTime = { value: 0 };
    this._pines(950);
    this._eucaliptos(280);
    this._cipreses(90);
    this._secos(60);
    this._arbustos(520);
    this._helechos(900);
    this._ichu(1500);
    this._troncosCaidos(34);
    this._tocones(28);
    this._rocas(120);
  }

  _material(opts = {}) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true, ...opts });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         float h = max(position.y, 0.0);
         float ph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17;
         float w = (sin(uTime * 1.1 + ph) + 0.5 * sin(uTime * 2.3 + ph * 1.7)) * 0.012 * h * h * 0.08;
         transformed.x += w; transformed.z += w * 0.6;`);
    };
    return m;
  }

  /** Posiciones válidas, con más densidad hacia afuera y (opcional) hacia la ladera. */
  _scatter(count, { minR = 0, maxR = 300, margin = 2.5, bias = 1.0, hill = 0 } = {}) {
    const out = []; let tries = 0;
    while (out.length < count && tries++ < count * 80) {
      let x, z;
      if (hill && this.rng.next() < hill) { x = this.rng.range(-230, 230); z = this.rng.range(-290, -52); }
      else {
        const r = minR + (maxR - minR) * Math.pow(this.rng.next(), bias), a = this.rng.range(0, Math.PI * 2);
        x = Math.cos(a) * r; z = Math.sin(a) * r + 20;
      }
      // agrupa en bosquecillos con ruido: deja claros naturales
      if (fbm(x * 0.03, z * 0.03, 3, 77) < 0.36 && this.rng.next() < 0.7) continue;
      if (this.isFree(x, z, margin)) out.push({ x, z });
    }
    return out;
  }

  _instance(geo, mat, spots, { scale = [0.8, 1.4], tilt = 0.04, collide = 0, hue = 0.04, light = 0.12, stretch = 0.15 } = {}) {
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const col = new THREE.Color();
    spots.forEach((sp, i) => {
      const k = this.rng.range(scale[0], scale[1]);
      e.set(this.rng.range(-tilt, tilt), this.rng.range(0, Math.PI * 2), this.rng.range(-tilt, tilt));
      q.setFromEuler(e);
      p.set(sp.x, terrainHeight(sp.x, sp.z) - 0.1, sp.z);
      s.set(k * this.rng.range(1 - stretch, 1 + stretch), k * this.rng.range(0.9, 1.15), k * this.rng.range(1 - stretch, 1 + stretch));
      m4.compose(p, q, s); mesh.setMatrixAt(i, m4);
      col.setHSL(0.5 + this.rng.range(-hue, hue) * 0, 0, 1);
      const v = 1 + this.rng.range(-light, light);
      col.setRGB(v * (1 + this.rng.range(-hue, hue)), v, v * (1 + this.rng.range(-hue, hue)));
      mesh.setColorAt(i, col);
      if (collide) this.trunks.push({ x: sp.x, z: sp.z, r: collide * k });
    });
    mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  _pines(n) {
    const r = this.rng, parts = [];
    parts.push(paint(branch(new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0.05, 4.6, 0), 0.42, 0.16, 8), 0x2a1c12, 0x5a4130, { noise: 0.1, rng: r }));
    // 9 pisos; cada uno = falda inferior colgante + cono superior desfasado
    for (let i = 0; i < 9; i++) {
      const t = i / 8, y = 2.0 + i * 0.95, rad = 3.5 * (1 - t) + 0.45;
      const skirt = jitter(new THREE.ConeGeometry(rad, 1.7, 9, 1).translate(0, y + 0.2, 0), 0.16 + rad * 0.03, r);
      parts.push(paint(skirt, 0x0b2a1b, 0x2c6844, { snow: 0xf4f8ff, ao: 0.35, noise: 0.12, rng: r }));
      const top = jitter(new THREE.ConeGeometry(rad * 0.68, 1.5, 7, 1).translate(0, y + 0.85, 0).rotateY(0.4), 0.1, r);
      parts.push(paint(top, 0x123a26, 0x3a7a50, { snow: 0xf4f8ff, ao: 0.2, noise: 0.1, rng: r }));
    }
    parts.push(paint(new THREE.ConeGeometry(0.25, 1.1, 6).translate(0, 11.2, 0), 0x1a4a2e, 0x3f8458, { snow: 0xf4f8ff }));
    const geo = mergeGeometries(parts.map(ni));
    const spots = this._scatter(n, { minR: 26, maxR: 340, margin: 3, bias: 0.75, hill: 0.45 });
    this._instance(geo, this._material(), spots, { scale: [0.65, 1.8], collide: 0.45, light: 0.18, hue: 0.05 });
  }

  _eucaliptos(n) {
    const r = this.rng, parts = [];
    const base = new THREE.Vector3(0, -0.2, 0), fork = new THREE.Vector3(0.4, 7, 0.2);
    parts.push(paint(branch(base, fork, 0.36, 0.2, 7), 0x7a7566, 0xc9c1ad, { noise: 0.18, rng: r })); // corteza clara descascarada
    const tops = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + r.range(-0.4, 0.4);
      const end = new THREE.Vector3(Math.cos(a) * r.range(1.5, 3), r.range(11, 14), Math.sin(a) * r.range(1.5, 3));
      parts.push(paint(branch(fork.clone().add(new THREE.Vector3(0, r.range(0, 1.5), 0)), end, 0.14, 0.05, 5), 0x8a8472, 0xc0b8a2));
      tops.push(end);
    }
    // follaje: manchones alargados y colgantes azul-verdosos con puntas más claras
    for (const end of tops.concat([fork.clone().setY(12.5)])) {
      for (let k = 0; k < 4; k++) {
        const g = jitter(new THREE.IcosahedronGeometry(r.range(0.9, 1.5), 1), 0.28, r)
          .scale(1.25, 0.65, 1.25)
          .translate(end.x + r.range(-1.3, 1.3), end.y + r.range(-1.4, 0.9), end.z + r.range(-1.3, 1.3));
        parts.push(paint(g, 0x24443a, 0x7da28b, { snow: 0xe6efff, ao: 0.3, noise: 0.12, rng: r }));
      }
    }
    const geo = mergeGeometries(parts.map(ni));
    const spots = this._scatter(n, { minR: 20, maxR: 280, margin: 3, bias: 0.85, hill: 0.4 });
    this._instance(geo, this._material(), spots, { scale: [0.8, 1.55], tilt: 0.08, collide: 0.35, hue: 0.06 });
  }

  _cipreses(n) {
    const r = this.rng;
    const g = jitter(new THREE.CylinderGeometry(0.08, 1.5, 12.5, 9, 6).translate(0, 6.9, 0), 0.12, r);
    const trunk = paint(new THREE.CylinderGeometry(0.15, 0.25, 1.4, 5).translate(0, 0.7, 0), 0x2b1d14, 0x3b2a1c);
    const geo = mergeGeometries([paint(g, 0x0a2418, 0x1d5836, { snow: 0xeef3ff, ao: 0.3, noise: 0.1, rng: r }), trunk].map(ni));
    this._instance(geo, this._material(), this._scatter(n, { minR: 24, maxR: 170, margin: 2.5 }), { scale: [0.8, 1.35], tilt: 0.02, collide: 0.9 });
  }

  /** Árboles secos/ramas desnudas: aportan silueta y variedad. */
  _secos(n) {
    const r = this.rng, parts = [];
    const root = new THREE.Vector3(0, -0.2, 0);
    const trunkTop = new THREE.Vector3(0.2, 5.5, 0);
    parts.push(paint(branch(root, trunkTop, 0.3, 0.12, 6), 0x2a2420, 0x4a403a, { noise: 0.15, rng: r }));
    const grow = (from, depth, dir, len) => {
      if (depth > 3) return;
      for (let i = 0; i < 2; i++) {
        const d = dir.clone().add(new THREE.Vector3(r.range(-0.7, 0.7), r.range(0.1, 0.6), r.range(-0.7, 0.7))).normalize();
        const to = from.clone().addScaledVector(d, len);
        parts.push(paint(branch(from, to, 0.1 / (depth + 1), 0.05 / (depth + 1), 4), 0x2a2420, 0x40372f));
        grow(to, depth + 1, d, len * 0.68);
      }
    };
    grow(trunkTop.clone(), 0, new THREE.Vector3(0, 1, 0), 2.2);
    const geo = mergeGeometries(parts.map(ni));
    this._instance(geo, this._material(), this._scatter(n, { minR: 30, maxR: 220, margin: 3, hill: 0.3 }), { scale: [0.8, 1.3], tilt: 0.06, collide: 0.3 });
  }

  _arbustos(n) {
    const r = this.rng, parts = [];
    for (let i = 0; i < 5; i++) {
      const g = jitter(new THREE.IcosahedronGeometry(r.range(0.45, 0.8), 1), 0.14, r).scale(1, 0.75, 1)
        .translate(r.range(-0.7, 0.7), r.range(0.3, 0.7), r.range(-0.7, 0.7));
      parts.push(paint(g, 0x1c3a28, 0x4a7a50, { snow: 0xf0f4ff, ao: 0.3, noise: 0.15, rng: r }));
    }
    const geo = mergeGeometries(parts.map(ni));
    this._instance(geo, this._material(), this._scatter(n, { minR: 16, maxR: 240, margin: 1.5, bias: 0.8, hill: 0.3 }), { scale: [0.7, 1.7], tilt: 0, light: 0.2, hue: 0.08 });
  }

  /** Helechos: abanico de frondas curvas. */
  _helechos(n) {
    const r = this.rng, parts = [];
    for (let f = 0; f < 9; f++) {
      const a = (f / 9) * Math.PI * 2, len = r.range(0.9, 1.3), seg = 5, w = 0.11;
      const pos = [], idx = [];
      for (let i = 0; i <= seg; i++) {
        const t = i / seg, rad = t * len, y = 0.25 + Math.sin(t * Math.PI * 0.85) * 0.55 - t * t * 0.2, ww = w * Math.sin((1 - t * 0.9) * Math.PI * 0.5 + 0.2) * 1.6;
        const cx = Math.cos(a) * rad, cz = Math.sin(a) * rad, px = -Math.sin(a) * ww, pz = Math.cos(a) * ww;
        pos.push(cx - px, y, cz - pz, cx + px, y, cz + pz);
        if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const gg = paint(g, 0x23472b, 0x5f9a58, { noise: 0.1, rng: r });
      parts.push(gg);
    }
    const geo = mergeGeometries(parts.map(ni));
    const mat = this._material({ side: THREE.DoubleSide, flatShading: false });
    this._instance(geo, mat, this._scatter(n, { minR: 14, maxR: 150, margin: 1.2, bias: 0.8, hill: 0.15 }), { scale: [0.7, 1.5], tilt: 0.05, light: 0.2 });
  }

  /** Ichu: macollas de pasto alto dorado, típicas del altiplano. */
  _ichu(n) {
    const r = this.rng, parts = [];
    for (let b = 0; b < 16; b++) {
      const a = r.range(0, Math.PI * 2), d = r.range(0, 0.3), h = r.range(0.7, 1.3), lean = r.range(0.15, 0.55);
      const dx = Math.cos(a), dz = Math.sin(a);
      const x0 = dx * d, z0 = dz * d;
      const g = new THREE.BufferGeometry();
      const w = 0.04;
      const pos = [x0 - w, 0, z0, x0 + w, 0, z0, x0 + dx * lean * 0.5 - w * 0.6, h * 0.6, z0 + dz * lean * 0.5, x0 + dx * lean * 0.5 + w * 0.6, h * 0.6, z0 + dz * lean * 0.5, x0 + dx * lean, h, z0 + dz * lean];
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
      parts.push(paint(g, 0x5a5430, 0xd0b872, { noise: 0.12, rng: r }));
    }
    const geo = mergeGeometries(parts.map(ni));
    const mat = this._material({ side: THREE.DoubleSide, flatShading: false });
    const spots = [];
    let t = 0;
    while (spots.length < n && t++ < n * 40) {
      const x = r.range(-200, 200), z = r.range(-260, 150);
      if (this.isFree(x, z, 0.6) && (z < -40 || Math.abs(x) > 60 || fbm(x * 0.05, z * 0.05, 2, 3) > 0.55)) spots.push({ x, z });
    }
    this._instance(geo, mat, spots, { scale: [0.8, 1.8], tilt: 0.06, light: 0.2, hue: 0.06 });
  }

  _troncosCaidos(n) {
    const geo = paint(new THREE.CylinderGeometry(0.3, 0.38, 5, 8).rotateZ(Math.PI / 2).translate(0, 0.32, 0), 0x2f2218, 0x5a4332, { noise: 0.15, rng: this.rng });
    this._instance(geo, this._material(), this._scatter(n, { minR: 22, maxR: 160, margin: 1.5 }), { scale: [0.6, 1.4], tilt: 0.04, collide: 0.6 });
  }

  _tocones(n) {
    const geo = paint(new THREE.CylinderGeometry(0.38, 0.5, 0.7, 8).translate(0, 0.3, 0), 0x2f2218, 0x6b5238, { noise: 0.12, rng: this.rng });
    this._instance(geo, this._material(), this._scatter(n, { minR: 20, maxR: 140, margin: 1.2 }), { scale: [0.7, 1.4], tilt: 0, collide: 0.4 });
  }

  _rocas(n) {
    const g = jitter(new THREE.DodecahedronGeometry(1, 1), 0.2, this.rng).scale(1.2, 0.7, 1).translate(0, 0.3, 0);
    const geo = paint(g, 0x30333b, 0x6d7280, { snow: 0xf2f6ff, noise: 0.12, rng: this.rng });
    this._instance(geo, this._material({ roughness: 1 }), this._scatter(n, { minR: 14, maxR: 260, margin: 1.2, hill: 0.4 }), { scale: [0.35, 1.5], tilt: 0.2, collide: 0.8 });
  }

  update(dt, time) { this.uTime.value = time; }
}

/** Predicado "¿está libre este punto?" a partir de la disposición del mundo. */
export function makeIsFree() {
  const B = CONFIG.building, P = CONFIG.plaza, K = CONFIG.parking, R = CONFIG.road, F = CONFIG.fire;
  return (x, z, m = 0) => {
    if (x > B.minX - 8 - m && x < B.maxX + 8 + m && z < P.maxZ + m && z > B.backZ - 9 - m) return false;
    if (x > P.minX - m && x < P.maxX + m && z > P.minZ - m && z < P.maxZ + m) return false;
    if (x > K.minX - 4 - m && x < K.maxX + 4 + m && z > K.minZ - 4 - m && z < K.maxZ + 4 + m) return false;
    if (Math.abs(z - R.z) < R.width / 2 + 6 + m) return false;
    if (x > -26 - m && x < 24 + m && z > P.maxZ && z < R.z - R.width / 2 - 4) return false; // lawn frontal despejado
    if (x > P.minX - m && x < B.minX && z > B.frontZ - 30 - m && z < P.maxZ) return false;     // costado izquierdo hasta la fogata
    if (Math.hypot(x - F.x, z - F.z) < F.clearingRadius + 2 + m) return false;
    if (Math.abs(x - F.x) < 4 + m && z > F.z && z < P.minZ + 8) return false;
    if (x > F.x && x < P.minX && Math.abs(z - (P.minZ + 4)) < 4 + m) return false;
    return true;
  };
}

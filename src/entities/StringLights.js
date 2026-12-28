import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { Rng } from '../utils/math.js';

const BULB_COLORS = [0xff3b30, 0xffc62e, 0x3ddc6a, 0x3aa0ff, 0xff7ad9, 0xfff1c9];

/**
 * Guirnaldas de luces navideñas: cable con catenaria entre puntos + focos instanciados
 * que titilan con fase propia. Un único InstancedMesh para todas las guirnaldas.
 */
export class StringLights extends Entity {
  /** @param {THREE.Vector3[][]} strands lista de polilíneas de puntos de anclaje */
  constructor(strands, { spacing = 0.55, sag = 0.6, palette = BULB_COLORS, seed = 12 } = {}) {
    super('StringLights');
    const rng = new Rng(seed);
    const bulbPos = [], wire = [];
    for (const strand of strands) {
      for (let i = 0; i < strand.length - 1; i++) {
        const a = strand[i], b = strand[i + 1], len = a.distanceTo(b);
        const steps = Math.max(2, Math.round(len / spacing));
        let prev = null;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const p = new THREE.Vector3().lerpVectors(a, b, t);
          p.y -= Math.sin(Math.PI * t) * sag * Math.min(1, len / 8) * 1.4;
          if (prev) wire.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
          if (k < steps) bulbPos.push(p.clone());
          prev = p;
        }
      }
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
    this.group.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0x0c0c10 })));

    const n = bulbPos.length;
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), n);
    this.base = []; this.phase = new Float32Array(n);
    const m4 = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      m4.makeTranslation(bulbPos[i].x, bulbPos[i].y - 0.06, bulbPos[i].z);
      this.mesh.setMatrixAt(i, m4);
      c.set(rng.pick(palette)); this.base.push(c.clone());
      this.mesh.setColorAt(i, c);
      this.phase[i] = rng.range(0, 6.28);
    }
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.level = 1;
    this.n = n; this._acc = 0; this._c = new THREE.Color();
  }

  setLevel(k) { this.level = k; this._acc = 1; }

  update(dt, time) {
    this._acc += dt;
    if (this._acc < 0.05) return;
    this._acc = 0;
    for (let i = 0; i < this.n; i++) {
      const tw = 0.55 + 0.45 * Math.sin(time * 2.6 + this.phase[i]) * Math.sin(time * 0.9 + this.phase[i] * 2);
      this._c.copy(this.base[i]).multiplyScalar(0.3 + (0.8 + tw * 2.6) * this.level);
      this.mesh.setColorAt(i, this._c);
    }
    this.mesh.instanceColor.needsUpdate = true;
  }
}

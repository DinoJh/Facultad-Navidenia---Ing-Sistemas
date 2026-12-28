import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { TextureFactory } from '../core/TextureFactory.js';
import { Gifts } from './Seating.js';
import { Rng } from '../utils/math.js';

const COLORS = [0xff3b30, 0xffc62e, 0x3ddc6a, 0x3aa0ff, 0xff7ad9, 0xfff1c9];

/** Árbol de Navidad: conos escalonados, espiral de luces, esferas, estrella luminosa y regalos. */
export class ChristmasTree extends Entity {
  constructor({ height = 10, position = new THREE.Vector3(), seed = 4, gifts = true, light = true } = {}) {
    super('ChristmasTree');
    this.group.position.copy(position);
    const rng = new Rng(seed), H = height;
    const needles = new THREE.MeshStandardMaterial({ color: 0x14502e, roughness: 0.95, flatShading: true });
    const tiers = 7;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, r = (1 - t) * H * 0.3 + 0.35, h = H * 0.27;
      const geo = new THREE.ConeGeometry(r, h, 14, 2, true);
      const p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) { // borde irregular tipo ramas
        const ang = Math.atan2(p.getZ(k), p.getX(k));
        if (p.getY(k) < 0) { const f = 1 + Math.sin(ang * 9 + i) * 0.08; p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f); }
      }
      geo.computeVertexNormals();
      const cone = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x14502e, roughness: 0.95, flatShading: true, side: THREE.DoubleSide }));
      cone.position.y = 1.2 + t * H * 0.72 + h * 0.4;
      cone.castShadow = true; cone.receiveShadow = true;
      this.group.add(cone);
    }
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 1.6, 8), new THREE.MeshStandardMaterial({ map: TextureFactory.bark(), roughness: 1 }));
    trunk.position.y = 0.8; this.group.add(trunk);
    void needles;

    // espiral de luces + esferas
    const bulbN = Math.round(H * 34), ballN = Math.round(H * 5);
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbN);
    const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 12, 10), new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.85, envMapIntensity: 2 }), ballN);
    const m4 = new THREE.Matrix4(), c = new THREE.Color();
    this.phase = new Float32Array(bulbN); this.cols = [];
    const radiusAt = (y) => Math.max(0.05, (1 - (y - 1.2) / (H * 0.98)) * H * 0.29 + 0.05);
    for (let i = 0; i < bulbN; i++) {
      const t = i / bulbN, y = 1.5 + t * H * 0.86, a = t * Math.PI * 2 * 9, r = radiusAt(y) * 0.98;
      m4.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r); bulbs.setMatrixAt(i, m4);
      c.set(COLORS[i % COLORS.length]); this.cols.push(c.clone()); bulbs.setColorAt(i, c); this.phase[i] = rng.range(0, 6.28);
    }
    for (let i = 0; i < ballN; i++) {
      const y = rng.range(1.6, H * 0.84), a = rng.range(0, Math.PI * 2), r = radiusAt(y) * 0.95;
      m4.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r); balls.setMatrixAt(i, m4);
      c.set(rng.pick([0xc0282d, 0xe0b030, 0x2a5aa0, 0xeeeeee, 0x8a3aa0])); balls.setColorAt(i, c);
    }
    bulbs.frustumCulled = false; this.bulbs = bulbs; this.group.add(bulbs, balls);

    // estrella
    const star = new THREE.Shape(), R = 0.65, r2 = 0.28;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? r2 : R;
      i ? star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    this.star = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: 0.18, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 }),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd45a).multiplyScalar(3.5), toneMapped: false }));
    this.star.position.set(0, H * 0.98 + 0.6, -0.09); this.group.add(this.star);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TextureFactory.softDot(256), color: 0xffd070, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(5); halo.position.y = H * 0.98 + 0.6; this.group.add(halo); this.halo = halo;

    if (light) {
      const l = new THREE.PointLight(0xffc870, 160, 30, 1.6); l.position.y = H * 0.45; this.group.add(l); this.light = l;
    }
    if (gifts) {
      const g = new Gifts(new THREE.Vector3(0, 0, 0), Math.round(H * 1.1), rng);
      g.group.position.y = 0; this.group.add(g.group);
    }
    this.level = 1; this.starMat = this.star.material; this._lightBase = 150;
    this.radius = H * 0.28;
  }

  setLevel(k) { this.level = k; this.starMat.color.set(0xffd45a).multiplyScalar(0.8 + 2.7 * k); this.halo.visible = k > 0.02; }

  update(dt, time) {
    this._a = (this._a ?? 0) + dt;
    if (this._a > 0.06) {
      this._a = 0;
      const c = new THREE.Color();
      for (let i = 0; i < this.cols.length; i++) {
        const tw = 0.5 + 0.5 * Math.sin(time * 3 + this.phase[i]) * Math.sin(time * 1.1 + this.phase[i] * 3);
        c.copy(this.cols[i]).multiplyScalar(0.3 + (0.6 + tw * 2.8) * this.level);
        this.bulbs.setColorAt(i, c);
      }
      this.bulbs.instanceColor.needsUpdate = true;
    }
    this.star.rotation.y = time * 0.6;
    this.halo.material.opacity = (0.6 + 0.25 * Math.sin(time * 2.1)) * this.level;
    if (this.light) this.light.intensity = (150 + 25 * Math.sin(time * 2.3)) * this.level;
  }
}

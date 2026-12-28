import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { Rng } from '../utils/math.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Moño rojo navideño: dos lazos (conos) + nudo + dos colas. */
function bowGeometry() {
  const parts = [];
  for (const s of [-1, 1]) {
    const loop = new THREE.ConeGeometry(0.2, 0.42, 8).rotateZ(s * Math.PI / 2).translate(s * 0.21, 0, 0);
    const tail = new THREE.BoxGeometry(0.09, 0.34, 0.015).translate(s * 0.07, -0.26, 0); tail.rotateZ(s * 0.25);
    parts.push(loop, tail);
  }
  parts.push(new THREE.SphereGeometry(0.075, 8, 6));
  const pos = [], nor = [], idx = [];
  let off = 0;
  for (const g of parts) {
    const ng = g.index ? g : g;
    pos.push(...ng.attributes.position.array); nor.push(...ng.attributes.normal.array);
    if (ng.index) for (const i of ng.index.array) idx.push(i + off); else for (let i = 0; i < ng.attributes.position.count; i++) idx.push(i + off);
    off += ng.attributes.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/**
 * Guirnalda de abeto con lazos rojos y luces cálidas, que cuelga con catenaria entre puntos de anclaje.
 * Una sola malla instanciada para lazos y otra para focos, sin importar cuántas guirnaldas haya.
 */
export class Garland extends Entity {
  /** @param {THREE.Vector3[][]} strands polilíneas; entre cada par de puntos cuelga un tramo */
  constructor(strands, { sag = 0.45, radius = 0.1, bowEvery = 1, bulbSpacing = 0.55, seed = 3, warm = true } = {}) {
    super('Garland');
    const rng = new Rng(seed), tubes = [], bows = [], bulbs = [];
    for (const strand of strands) {
      for (let i = 0; i < strand.length - 1; i++) {
        const a = strand[i], b = strand[i + 1], len = a.distanceTo(b);
        const pts = [];
        const steps = Math.max(6, Math.round(len / 0.4));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps, p = new THREE.Vector3().lerpVectors(a, b, t);
          p.y -= Math.sin(Math.PI * t) * sag * Math.min(1.6, len / 4);
          pts.push(p);
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        tubes.push(new THREE.TubeGeometry(curve, steps * 2, radius, 6, false));
        const nb = Math.max(1, Math.round(len / bulbSpacing));
        for (let k = 0; k < nb; k++) bulbs.push(curve.getPoint((k + 0.5) / nb).add(new THREE.Vector3(rng.range(-0.03, 0.03), -radius * 0.6, rng.range(-0.02, 0.06))));
        if (i % bowEvery === 0) bows.push(a.clone().add(new THREE.Vector3(0, -0.02, 0.06)));
        if (i === strand.length - 2) bows.push(b.clone().add(new THREE.Vector3(0, -0.02, 0.06)));
      }
    }
    // abeto: tubo con color de aguja y rugosidad
    const merged = mergeTubes(tubes);
    this.group.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: 0x1b5a30, roughness: 0.95, flatShading: true })));

    const bowMesh = new THREE.InstancedMesh(bowGeometry(), new THREE.MeshStandardMaterial({ color: 0xc8141c, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide }), bows.length);
    const m4 = new THREE.Matrix4();
    bows.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); bowMesh.setMatrixAt(i, m4); });
    this.group.add(bowMesh);

    this.bulbMat = new THREE.MeshBasicMaterial({ color: warm ? 0xffc880 : 0xffffff, toneMapped: false });
    this.bulbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), this.bulbMat, bulbs.length);
    bulbs.forEach((p, i) => { m4.makeTranslation(p.x, p.y, p.z); this.bulbMesh.setMatrixAt(i, m4); });
    this.bulbMesh.frustumCulled = false;
    this.group.add(this.bulbMesh);
    this.group.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    this.warm = new THREE.Color(warm ? 0xffc880 : 0xffffff);
  }

  setLevel(k) { this.bulbMat.color.copy(this.warm).multiplyScalar(0.25 + 3.2 * k); }
}

function mergeTubes(geos) {
  const pos = [], nor = [], idx = []; let off = 0;
  for (const g of geos) {
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    for (const i of g.index.array) idx.push(i + off);
    off += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}

const WREATH_MATS = {
  fir: new THREE.MeshStandardMaterial({ color: 0x1b5a30, roughness: 0.95, flatShading: true }),
  berry: new THREE.MeshStandardMaterial({ color: 0xc8141c, roughness: 0.4 }),
  bow: new THREE.MeshStandardMaterial({ color: 0xc8141c, roughness: 0.5, side: THREE.DoubleSide }),
  bulb: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc880).multiplyScalar(2.2), toneMapped: false }),
};

/** Corona navideña: aro de abeto con bayas, moño rojo y luces (4 mallas; materiales compartidos). */
export function makeWreath(radius = 0.42) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.28, 8, 24), WREATH_MATS.fir));
  const rng = new Rng(7), strip = (geo) => { for (const k of ['uv']) geo.deleteAttribute(k); return geo; };
  const berries = [], bulbs = [];
  for (let i = 0; i < 12; i++) {
    const a = rng.range(0, Math.PI * 2);
    berries.push(strip(new THREE.SphereGeometry(0.035, 6, 5).translate(Math.cos(a) * radius, Math.sin(a) * radius, radius * 0.22)));
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    bulbs.push(strip(new THREE.SphereGeometry(0.025, 6, 5).translate(Math.cos(a) * radius, Math.sin(a) * radius, radius * 0.3)));
  }
  g.add(new THREE.Mesh(mergeGeometries(berries), WREATH_MATS.berry), new THREE.Mesh(mergeGeometries(bulbs), WREATH_MATS.bulb));
  const bow = new THREE.Mesh(bowGeometry(), WREATH_MATS.bow);
  bow.position.set(0, -radius, radius * 0.3); bow.scale.setScalar(1.3); g.add(bow);
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  g.userData.bulbMat = WREATH_MATS.bulb;
  return g;
}

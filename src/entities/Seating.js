import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { TextureFactory } from '../core/TextureFactory.js';

/** Banco rústico hecho con un tronco tumbado (para sentarse alrededor de la fogata). */
export function logBench(length = 2.4) {
  const g = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ map: TextureFactory.bark(), color: 0x7a6a58, roughness: 1 });
  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, length, 12), bark);
  log.rotation.z = Math.PI / 2; log.position.y = 0.26;
  const cut = new THREE.MeshStandardMaterial({ color: 0xc8a070, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.CircleGeometry(0.245, 12), cut);
    c.position.set(s * (length / 2 + 0.001), 0.26, 0); c.rotation.y = s * Math.PI / 2; g.add(c);
  }
  log.castShadow = log.receiveShadow = true;
  g.add(log);
  return g;
}

/** Silla plegable de camping. */
export function campChair(color = 0x2a5aa0) {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.5, metalness: 0.8 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.46), cloth); seat.position.y = 0.42;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.04), cloth); back.position.set(0, 0.68, -0.22); back.rotation.x = -0.18;
  g.add(seat, back);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 6), metal);
    leg.position.set(x * 0.22, 0.21, z * 0.2); g.add(leg);
  }
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return g;
}

/** Cajas de regalo con moño, para dejar bajo los árboles. */
export class Gifts extends Entity {
  constructor(center, n = 9, rng) {
    super('Gifts');
    this.group.position.copy(center);
    const colors = [0xc0282d, 0x1f7a4a, 0x2a5aa0, 0xe0b030, 0x8a3aa0, 0xeeeeee];
    for (let i = 0; i < n; i++) {
      const w = rng.range(0.35, 0.8), h = rng.range(0.3, 0.7), d = rng.range(0.35, 0.8);
      const c = rng.pick(colors), ribbon = rng.pick([0xe0b030, 0xc0282d, 0xffffff]);
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }));
      const rm = new THREE.MeshStandardMaterial({ color: ribbon, roughness: 0.4, metalness: 0.3 });
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, h + 0.01, 0.07), rm);
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, h + 0.01, d + 0.01), rm);
      const bow = new THREE.Mesh(new THREE.TorusKnotGeometry(0.07, 0.025, 24, 6), rm); bow.position.y = h / 2 + 0.05;
      const grp = new THREE.Group(); grp.add(box, r1, r2, bow);
      const a = rng.range(0, Math.PI * 2), r = rng.range(0.6, 2.2);
      grp.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r); grp.rotation.y = rng.range(0, 3);
      grp.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      this.group.add(grp);
    }
  }
}

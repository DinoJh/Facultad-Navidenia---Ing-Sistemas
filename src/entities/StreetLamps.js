import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { TextureFactory } from '../core/TextureFactory.js';

/**
 * Postes de alumbrado: poste + brazo + luminaria emisiva (bloom), halo y charco de luz en el suelo.
 * Las luces reales las gestiona un LightPool aparte con `lightDefs`.
 */
export class StreetLamps extends Entity {
  /** @param {{x:number,z:number,rot?:number,h?:number}[]} spots */
  constructor(spots) {
    super('StreetLamps');
    const metal = new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.45, metalness: 0.8 });
    const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd9a0).multiplyScalar(3.2) });
    const glowTex = TextureFactory.softDot(256);
    this.lightDefs = [];
    this.colliders = [];
    this.bulbMat = bulb; this.halos = []; this.pools = [];
    for (const s of spots) {
      const h = s.h ?? 7.2, g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, h, 10), metal); pole.position.y = h / 2;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.5, 10), metal); base.position.y = 0.25;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.08), metal); arm.position.set(0.75, h - 0.1, 0);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 0.34), metal); head.position.set(1.4, h - 0.12, 0);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.24), bulb); lamp.position.set(1.4, h - 0.19, 0);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffc27a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(5); halo.position.set(1.4, h - 0.3, 0);
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffa95a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      pool.rotation.x = -Math.PI / 2; pool.position.set(1.4, 0.08, 0);
      g.add(pole, base, arm, head, lamp, halo, pool);
      this.halos.push(halo); this.pools.push(pool);
      g.traverse((m) => { if (m.isMesh && m.material === metal) { m.castShadow = true; } });
      g.position.set(s.x, 0, s.z); g.rotation.y = s.rot ?? 0;
      this.group.add(g);
      const lp = new THREE.Vector3(1.4, h - 0.4, 0).applyAxisAngle(THREE.Object3D.DEFAULT_UP, s.rot ?? 0).add(new THREE.Vector3(s.x, 0, s.z));
      this.lightDefs.push({ pos: [lp.x, lp.y, lp.z], energia: 85, color: [1, 0.78, 0.5] });
      this.colliders.push({ x: s.x, z: s.z, r: 0.3 });
    }
  }

  /** 1 = noche (encendidos) · 0 = día (apagados). */
  setLevel(k) {
    this.bulbMat.color.set(0xffd9a0).multiplyScalar(0.35 + 2.85 * k);
    this.halos.forEach((h) => { h.material.opacity = 0.55 * k; h.visible = k > 0.02; });
    this.pools.forEach((p) => { p.material.opacity = 0.35 * k; p.visible = k > 0.02; });
  }
}

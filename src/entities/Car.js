import * as THREE from 'three';
import { Entity } from '../core/Entity.js';

/** Perfiles laterales (x: largo, y: alto) de cada carrocería. Parte baja y cabina por separado. */
const BODIES = {
  sedan: {
    L: 4.5, W: 1.8, ride: 0.18,
    lower: [[-2.25, 0.3], [-2.25, 0.82], [-1.55, 0.92], [-0.2, 0.96], [1.2, 0.9], [2.2, 0.74], [2.25, 0.34]],
    cabin: [[-1.45, 0.92], [-0.95, 1.42], [0.55, 1.44], [1.35, 0.92]],
  },
  suv: {
    L: 4.6, W: 1.9, ride: 0.28,
    lower: [[-2.3, 0.42], [-2.3, 1.1], [-1.9, 1.15], [1.4, 1.05], [2.3, 0.86], [2.3, 0.45]],
    cabin: [[-2.05, 1.12], [-1.85, 1.72], [0.8, 1.74], [1.55, 1.08]],
  },
  hatch: {
    L: 3.9, W: 1.7, ride: 0.16,
    lower: [[-1.95, 0.3], [-1.95, 0.88], [-1.5, 0.94], [1.0, 0.9], [1.95, 0.72], [1.95, 0.34]],
    cabin: [[-1.8, 0.92], [-1.3, 1.45], [0.5, 1.45], [1.15, 0.9]],
  },
  pickup: {
    L: 5.2, W: 1.95, ride: 0.32,
    lower: [[-2.6, 0.45], [-2.6, 1.0], [-0.5, 1.0], [-0.5, 1.12], [1.7, 1.08], [2.6, 0.9], [2.6, 0.48]],
    cabin: [[-0.5, 1.1], [-0.2, 1.7], [1.1, 1.72], [1.75, 1.08]],
  },
};

const GLASS = new THREE.MeshPhysicalMaterial({
  color: 0x0c1220, roughness: 0.05, metalness: 0.2, clearcoat: 1, envMapIntensity: 2.0,
});
const TIRE = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.95 });
const RIM = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, roughness: 0.3, metalness: 0.9 });
const PLASTIC = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.7 });
const HEAD = new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xfff0c0, emissiveIntensity: 0.15, roughness: 0.2 });
const TAIL = new THREE.MeshStandardMaterial({ color: 0x6a0a0a, emissive: 0xff1010, emissiveIntensity: 0.6, roughness: 0.3 });

function extrude(points, width, bevel = 0.06) {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 4,
  });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  return g;
}

/**
 * Auto procedural. Eje X local = adelante. Soporta luces delanteras reales (SpotLight) y
 * ruedas que giran cuando el auto se mueve.
 */
export class Car extends Entity {
  constructor({ type = 'sedan', color = 0xb3262d, lights = false } = {}) {
    super('Car');
    const d = BODIES[type];
    this.spec = d; this.wheels = [];
    const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.4 });
    this.paint = paint;

    const lower = new THREE.Mesh(extrude(d.lower, d.W), paint);
    lower.position.y = d.ride;
    const cabinShell = new THREE.Mesh(extrude(d.cabin, d.W * 0.86, 0.05), paint);
    cabinShell.position.y = d.ride;
    // cristales ligeramente más pequeños que la cabina
    const glassPts = d.cabin.map(([x, y], i) => {
      const cx = d.cabin.reduce((a, p) => a + p[0], 0) / d.cabin.length;
      const cy = d.cabin.reduce((a, p) => a + p[1], 0) / d.cabin.length;
      return [x + (cx - x) * 0.09, y + (cy - y) * 0.12 - (i > 0 && i < 3 ? 0.02 : 0)];
    });
    const glass = new THREE.Mesh(extrude(glassPts, d.W * 0.86 + 0.07, 0.01), GLASS);
    glass.position.y = d.ride + 0.0;
    // techo pintado encima de los cristales
    const roof = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(d.cabin[2][0] - d.cabin[1][0]) + 0.1, 0.05, d.W * 0.84), paint);
    roof.position.set((d.cabin[1][0] + d.cabin[2][0]) / 2, d.ride + d.cabin[1][1] + 0.05, 0);
    this.group.add(lower, cabinShell, glass, roof);

    // parachoques, faros, luces traseras, parrilla
    const hy = d.ride + d.lower[d.lower.length - 2][1] - 0.22;
    const front = d.L / 2;
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.4), HEAD);
      hl.position.set(front + 0.01, hy, s * d.W * 0.34); this.group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.45), TAIL);
      tl.position.set(-front - 0.01, d.ride + d.lower[1][1] - 0.15, s * d.W * 0.36); this.group.add(tl);
    }
    this.headMat = HEAD;
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, d.W * 0.98), PLASTIC); bumperF.position.set(front, d.ride + 0.38, 0);
    const bumperR = bumperF.clone(); bumperR.position.x = -front;
    this.group.add(bumperF, bumperR);

    // ruedas
    const r = 0.37, wx = d.L * 0.31;
    const tireG = new THREE.CylinderGeometry(r, r, 0.26, 20); tireG.rotateX(Math.PI / 2);
    const rimG = new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.28, 12); rimG.rotateX(Math.PI / 2);
    for (const x of [-wx, wx]) for (const z of [-1, 1]) {
      const w = new THREE.Group();
      w.add(new THREE.Mesh(tireG, TIRE), new THREE.Mesh(rimG, RIM));
      w.position.set(x, r, z * (d.W / 2 - 0.13));
      this.group.add(w); this.wheels.push(w);
    }
    this.group.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });

    if (lights) {
      this.headMat = HEAD.clone(); this.headMat.emissiveIntensity = 3;
      const sl = new THREE.SpotLight(0xfff0d0, 1400, 55, 0.5, 0.6, 1.4);
      sl.position.set(front, hy, 0); sl.target.position.set(front + 12, 0, 0);
      this.group.add(sl, sl.target);
      this.group.traverse((m) => { if (m.isMesh && m.material === HEAD) m.material = this.headMat; });
    }
    this.radius = Math.hypot(d.L, d.W) / 2;
  }

  spin(dist) { for (const w of this.wheels) w.rotation.z -= dist / 0.37; }
}

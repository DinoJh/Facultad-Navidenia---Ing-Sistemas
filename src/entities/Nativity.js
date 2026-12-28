import * as THREE from 'three';
import { Entity } from '../core/Entity.js';

const std = (color, rough = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; };

/** Figura humana sencilla: túnica cónica, cabeza, brazos, y opcionalmente capucha / corona / bastón. */
function person({ robe, h = 0.6, skin = 0xe2b38a, hood = null, crown = false, staff = false, kneel = false, beard = false, hat = null, gift = null }) {
  const g = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(0.075, kneel ? 0.2 : 0.17, h, 12), std(robe, 0.85), 0, h / 2, 0);
  g.add(body);
  const hy = h + 0.075;
  g.add(mesh(new THREE.SphereGeometry(0.07, 14, 10), std(skin, 0.7), 0, hy, 0.01));
  for (const s of [-1, 1]) {
    const arm = mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.26, 8), std(robe, 0.85), s * 0.1, h * 0.72, 0.07);
    arm.rotation.x = -0.9; arm.rotation.z = s * 0.15; g.add(arm);
  }
  if (hood) {
    const cap = mesh(new THREE.SphereGeometry(0.088, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), std(hood, 0.9), 0, hy + 0.005, -0.012);
    cap.rotation.x = -0.35; g.add(cap);
    g.add(mesh(new THREE.CylinderGeometry(0.09, 0.115, 0.1, 12, 1, true), std(hood, 0.9, { side: THREE.DoubleSide }), 0, h - 0.02, -0.04));
  }
  if (crown) g.add(mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.075, 8), std(0xe6b422, 0.3, { metalness: 0.8 }), 0, hy + 0.085, 0));
  if (hat) g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 12), std(hat, 0.9), 0, hy + 0.06, 0));
  if (beard) g.add(mesh(new THREE.SphereGeometry(0.055, 10, 8), std(0x4a3a2a, 1), 0, hy - 0.05, 0.035));
  if (staff) { const s = mesh(new THREE.CylinderGeometry(0.014, 0.018, h * 1.45, 6), std(0x6a4a2a, 0.9), 0.2, h * 0.72, 0.08); g.add(s); }
  if (gift) {
    const b = mesh(new THREE.BoxGeometry(0.1, 0.08, 0.1), std(gift, 0.3, { metalness: 0.7 }), 0, h * 0.62, 0.17);
    g.add(b);
  }
  return g;
}

function animal({ color, size = 1, horns = false, ears = false, wool = false }) {
  const g = new THREE.Group();
  const m = std(color, 0.95);
  if (wool) {
    for (let i = 0; i < 7; i++) g.add(mesh(new THREE.SphereGeometry(0.07 * size, 8, 6), m, (Math.random() - 0.5) * 0.14 * size, 0.17 * size + Math.random() * 0.04, (Math.random() - 0.5) * 0.18 * size));
  } else g.add(mesh(new THREE.BoxGeometry(0.2 * size, 0.2 * size, 0.42 * size), m, 0, 0.26 * size, 0));
  g.add(mesh(new THREE.BoxGeometry(0.11 * size, 0.12 * size, 0.15 * size), std(wool ? 0x2a2a2a : color, 0.95), 0, 0.28 * size, 0.26 * size));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(mesh(new THREE.CylinderGeometry(0.018 * size, 0.018 * size, 0.16 * size, 6), std(0x2a2a2a, 1), x * 0.06 * size, 0.08 * size, z * 0.15 * size));
  if (horns) for (const s of [-1, 1]) { const h = mesh(new THREE.ConeGeometry(0.014 * size, 0.07 * size, 6), std(0xeee6c8), s * 0.06 * size, 0.37 * size, 0.27 * size); h.rotation.z = -s * 0.8; g.add(h); }
  if (ears) for (const s of [-1, 1]) g.add(mesh(new THREE.ConeGeometry(0.022 * size, 0.12 * size, 6), m, s * 0.04 * size, 0.4 * size, 0.24 * size));
  return g;
}

/**
 * Nacimiento navideño: portal de madera con techo de paja, la Sagrada Familia, el buey y la mula,
 * pastores con ovejas y los tres Reyes Magos. Todo procedural; el frente apunta a +Z.
 */
export class Nativity extends Entity {
  constructor() {
    super('Nativity');
    const g = this.group;
    const wood = std(0x6b4a2b, 0.9), darkWood = std(0x4a3320, 0.95), straw = std(0xc9a24c, 1), hay = std(0xd8b45a, 1);

    // base
    g.add(mesh(new THREE.BoxGeometry(4.2, 0.1, 2.7), std(0x3f6b34, 1), 0, 0.05, 0));       // musgo
    const rim = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.06, 2.8), darkWood); rim.position.y = 0.02; g.add(rim);
    for (let i = 0; i < 26; i++) {  // briznas de paja sobre el piso
      const a = mesh(new THREE.ConeGeometry(0.03, 0.1, 4), hay, (Math.random() - 0.5) * 1.8, 0.11, -0.8 + Math.random() * 1.4); a.rotation.set(Math.random() * 3, 0, Math.random() * 3); g.add(a);
    }

    // portal
    for (const [x, z] of [[-1.0, -0.95], [1.0, -0.95], [-1.0, 0.25], [1.0, 0.25]]) g.add(mesh(new THREE.BoxGeometry(0.09, 1.25, 0.09), wood, x, 0.72, z));
    g.add(mesh(new THREE.BoxGeometry(2.1, 1.0, 0.06), darkWood, 0, 0.65, -0.98));               // fondo
    for (let i = -4; i <= 4; i++) g.add(mesh(new THREE.BoxGeometry(0.015, 1.0, 0.07), std(0x2f2113, 1), i * 0.23, 0.65, -0.97));
    const roofA = mesh(new THREE.BoxGeometry(2.5, 0.07, 1.0), straw, 0, 1.55, -0.38);
    const roofB = roofA.clone();
    roofA.position.set(0, 1.58, -0.62); roofA.rotation.x = 0.55;
    roofB.position.set(0, 1.58, -0.12); roofB.rotation.x = -0.55;
    // dos aguas: pendiente hacia el fondo y hacia el frente
    roofA.position.set(0, 1.5, -0.78); roofB.position.set(0, 1.5, 0.05);
    g.add(roofA, roofB);
    g.add(mesh(new THREE.BoxGeometry(2.55, 0.06, 0.08), darkWood, 0, 1.79, -0.37));            // cumbrera

    // pesebre con el Niño
    const manger = new THREE.Group(); manger.position.set(0, 0.1, -0.2);
    manger.add(mesh(new THREE.BoxGeometry(0.5, 0.16, 0.26), wood, 0, 0.1, 0));
    manger.add(mesh(new THREE.BoxGeometry(0.44, 0.06, 0.2), hay, 0, 0.19, 0));
    const baby = mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.2, 10), std(0xf2ecd8, 0.8), 0.02, 0.24, 0); baby.rotation.z = Math.PI / 2; manger.add(baby);
    manger.add(mesh(new THREE.SphereGeometry(0.04, 10, 8), std(0xeab894, 0.7), -0.1, 0.25, 0));
    for (const s of [-1, 1]) { const leg = mesh(new THREE.BoxGeometry(0.04, 0.2, 0.04), wood, s * 0.17, 0.02, 0); leg.rotation.z = s * 0.4; manger.add(leg); }
    g.add(manger);
    const glow = new THREE.PointLight(0xffc880, 2.2, 3.2, 2); glow.position.set(0, 0.6, -0.05); g.add(glow);

    // personajes
    const mary = person({ robe: 0x2f5fa8, h: 0.4, hood: 0xf4f0e6, kneel: true }); mary.position.set(-0.5, 0.1, -0.15); mary.rotation.y = Math.PI / 2; g.add(mary);
    const joseph = person({ robe: 0x7a5530, h: 0.62, hood: 0x3f2a18, staff: true, beard: true }); joseph.position.set(0.52, 0.1, -0.2); joseph.rotation.y = -Math.PI / 2; g.add(joseph);

    const ox = animal({ color: 0x6b4a32, size: 1.2, horns: true }); ox.position.set(-0.75, 0.1, -0.7); ox.rotation.y = 0.45; g.add(ox);
    const donkey = animal({ color: 0x8b8b92, size: 1.05, ears: true }); donkey.position.set(0.75, 0.1, -0.68); donkey.rotation.y = -0.45; g.add(donkey);

    // pastores y ovejas (izquierda)
    const shep = person({ robe: 0x9a7a4a, h: 0.55, hood: 0x6a4a2a, staff: true }); shep.position.set(-1.45, 0.1, 0.45); shep.rotation.y = Math.PI / 2 - 0.2; g.add(shep);
    const shep2 = person({ robe: 0x7a4a3a, h: 0.48, hat: 0x3a2a1a, kneel: true }); shep2.position.set(-1.1, 0.1, 0.8); shep2.rotation.y = Math.PI / 2 + 0.3; g.add(shep2);
    for (const [x, z, r] of [[-0.8, 0.7, 0.3], [-1.75, 0.95, 1.2], [-1.25, 1.1, 2.0]]) { const s = animal({ color: 0xf1ede2, size: 1, wool: true }); s.position.set(x, 0.1, z); s.rotation.y = r; g.add(s); }

    // Reyes Magos (derecha)
    for (const [i, c] of [[0, 0xa8232b], [1, 0x6a2f86], [2, 0x1f7a4a]].entries()) {
      const k = person({ robe: c[1], h: 0.56 - i * 0.03, hood: null, crown: true, beard: true, gift: [0xe6b422, 0xd9dde4, 0xb4501e][i], kneel: false });
      k.position.set(1.25 + i * 0.28, 0.1, 0.35 + i * 0.35); k.rotation.y = -Math.PI / 2 - 0.35 + i * 0.1; g.add(k);
    }

    // estrella de Belén
    const shape = new THREE.Shape(), R = 0.2, r = 0.085;
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rad = i % 2 ? r : R; i ? shape.lineTo(Math.cos(a) * rad, Math.sin(a) * rad) : shape.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); }
    shape.closePath();
    this.starMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe08a).multiplyScalar(2.5), toneMapped: false });
    this.star = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false }), this.starMat);
    this.star.position.set(0, 2.2, -0.35); g.add(this.star);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.45, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe08a).multiplyScalar(1.4), toneMapped: false, transparent: true, opacity: 0.55 }));
    tail.position.set(0, 1.93, -0.34); tail.rotation.x = 0; g.add(tail);
  }

  update(dt, time) { this.star.rotation.y = Math.sin(time * 0.8) * 0.4; }
}

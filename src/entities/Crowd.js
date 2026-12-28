import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { Person } from './Person.js';
import { Humanoid } from './Humanoid.js';
import { logBench, campChair } from './Seating.js';
import { Rng } from '../utils/math.js';

const COATS = [0xb3262d, 0x2a4f9a, 0x1f6b44, 0x2b2b30, 0xd27a22, 0x6b3a8a, 0xe8e2d2, 0x37707a];
const HATS = ['santa', 'santa', 'beanie', 'beanie', 'antlers', 'none'];

/**
 * Grupo de personas alrededor de la fogata: sentadas en troncos y sillas,
 * conversando de pie, brindando y saludando. Todas orientadas hacia el fuego.
 */
export class Crowd extends Entity {
  constructor(center, people = null) {
    super('Crowd');
    this.center = center.clone();
    this.group.position.copy(center);
    this.people = [];
    this.colliders = [];
    const rng = new Rng(555);

    const seats = [];
    // 5 troncos-banco en círculo (radio 5) con hueco hacia el sendero
    const benchAngles = [0.35, 1.25, 2.15, 3.05, 4.0, 4.9].map((a) => a + 0.2);
    benchAngles.forEach((a, i) => {
      const R = 5.2;
      const b = logBench(2.6);
      b.position.set(Math.cos(a) * R, 0, Math.sin(a) * R);
      b.rotation.y = -a + Math.PI / 2; // eje del tronco tangente al círculo
      this.group.add(b);
      // dos personas por banco
      for (const off of [-0.55, 0.55]) {
        const tx = -Math.sin(a), tz = Math.cos(a);
        seats.push({ x: Math.cos(a) * R + tx * off, z: Math.sin(a) * R + tz * off, y: 0.5, ang: a });
      }
      this.colliders.push({ x: center.x + Math.cos(a) * R, z: center.z + Math.sin(a) * R, r: 1.5 });
    });
    // sillas de camping en un segundo anillo
    [0.8, 2.6, 3.5].forEach((a, i) => {
      const R = 7.3;
      const c = campChair([0x2a5aa0, 0xb3262d, 0x1f7a4a][i]);
      c.position.set(Math.cos(a) * R, 0, Math.sin(a) * R); c.rotation.y = -a - Math.PI / 2;
      this.group.add(c);
      seats.push({ x: Math.cos(a) * R, z: Math.sin(a) * R, y: 0.45, ang: a });
    });

    seats.forEach((s, i) => {
      if (people) {
        const h = new Humanoid(people, {
          kind: 'xbot', pose: 'sit', seed: 100 + i, shirt: COATS[i % COATS.length], hat: HATS[i % HATS.length],
          pants: rng.pick([0x1d2433, 0x2c3a52, 0x3a3228, 0x20262e]), glove: rng.pick([0x24262b, 0xb3262d, 0xe8e2d2, 0x2a4f9a]),
          skin: rng.pick([0xf0c7a0, 0xd9a47a, 0xb87d56, 0x8d5a3b]), glasses: rng.next() < 0.2,
          hair: rng.next() < 0.8 ? rng.pick([0x1a1410, 0x3a2a1c, 0x6a4a2a, 0x222222]) : undefined, scale: rng.range(0.95, 1.04),
        });
        h.group.position.set(s.x, 0, s.z);
        h.group.rotation.y = Math.atan2(-s.x, -s.z);
        this.group.add(h.group); this.people.push(h);
        return;
      }
      const p = new Person({
        pose: i % 4 === 1 ? 'talk' : i % 3 === 0 ? 'drink' : 'sit', seed: 100 + i,
        shirt: COATS[i % COATS.length], hat: HATS[i % HATS.length], scale: i === 5 ? 0.78 : rng.range(0.94, 1.06),
        pants: rng.pick([0x1d2433, 0x2c3a52, 0x3a3228, 0x20262e]),
        hairStyle: rng.pick(['short', 'short', 'long', 'ponytail', 'bald']), glasses: rng.next() < 0.2,
        glove: rng.pick([0x24262b, 0xb3262d, 0xe8e2d2, 0x2a4f9a]), scarf: rng.pick([0xc0282d, 0x1f7a4a, 0xe0b030, 0xeeeeee, 0x2a5aa0]),
      });
      p.group.position.set(s.x, s.y - 0.0, s.z);
      p.hips.position.y = 0.0; // sentado: el origen está en el asiento
      p.body.position.y = 0;
      this._sit(p);
      p.group.rotation.y = Math.atan2(-s.x, -s.z); // mira al centro
      this.group.add(p.group); this.people.push(p);
    });

    // de pie, conversando y celebrando (radio 8-10)
    const standing = [
      { x: 8.5, z: -3.4, pose: 'talk', face: [9.4, -2.2] },
      { x: 9.6, z: -2.4, pose: 'drink', face: [8.4, -3.2] },
      { x: -8.6, z: 3.2, pose: 'wave', face: [0, 9] },
      { x: -2.2, z: 9.2, pose: 'drink', face: 'fire' },
      { x: 3.6, z: 8.6, pose: 'talk', face: [2.6, 7.4] },
      { x: 2.6, z: 7.6, pose: 'talk', face: [3.6, 8.5] },
    ];
    standing.forEach((s, i) => {
      const NAMES = { 0: ['Ing. Bejar', { glasses: true }], 1: ['Ing. Elmer', { glasses: true }], 3: ['Ing. Wildo', {}], 4: ['Ing. Feder', { hairStyle: 'short' }] };
      const named = NAMES[i];
      if (people) {
        const dancer = i === 2 || i === 5;
        const h = new Humanoid(people, {
          kind: dancer ? 'michelle' : 'xbot', seed: 300 + i, anim: s.pose === 'talk' ? 'agree' : 'idle',
          shirt: COATS[(i + 3) % COATS.length], hat: named ? (i === 0 ? 'beanie' : 'none') : HATS[(i + 1) % HATS.length],
          pants: rng.pick([0x1d2433, 0x2c3a52, 0x3a3228]), glove: rng.pick([0x24262b, 0xe8e2d2, 0x2a4f9a]),
          skin: rng.pick([0xf0c7a0, 0xd9a47a, 0xb87d56]), hair: rng.pick([0x1a1410, 0x3a2a1c, 0x222222]),
          scale: dancer ? 1.08 : rng.range(0.97, 1.05), name: named?.[0], ...(named?.[1] ?? {}),
        });
        h.group.position.set(s.x, 0, s.z);
        const f2 = s.face === 'fire' ? [0, 0] : s.face;
        h.group.rotation.y = Math.atan2(f2[0] - s.x, f2[1] - s.z);
        this.group.add(h.group); this.people.push(h);
        this.colliders.push({ x: center.x + s.x, z: center.z + s.z, r: 0.45 });
        return;
      }
      const p = new Person({
        pose: s.pose, seed: 300 + i, shirt: COATS[(i + 3) % COATS.length], hat: named ? 'none' : HATS[(i + 1) % HATS.length],
        scale: rng.range(0.96, 1.06), name: named?.[0], ...(named?.[1] ?? {}),
      });
      p.group.position.set(s.x, 0, s.z);
      const f = s.face === 'fire' ? [0, 0] : s.face;
      p.group.rotation.y = Math.atan2(f[0] - s.x, f[1] - s.z);
      this.group.add(p.group); this.people.push(p);
      this.colliders.push({ x: center.x + s.x, z: center.z + s.z, r: 0.45 });
    });
  }

  /** Acomoda las articulaciones para quedar sentado: la pelvis queda en el origen del grupo. */
  _sit(p) {
    p.hips.position.y = 0.1; // pelvis sobre el asiento
  }

  update(dt, time, engine) { for (const p of this.people) p.update(dt, time, engine); }
}

import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { Car } from './Car.js';
import { CONFIG } from '../config.js';
import { Rng } from '../utils/math.js';

const PALETTE = [0xb3262d, 0x1f3f7a, 0xe8e8ea, 0x1a1c20, 0x7a7e86, 0x1f6b44, 0xd49a1f, 0x5a2a7a];
const TYPES = ['sedan', 'suv', 'hatch', 'pickup'];

/** Autos estacionados en el parqueo y algunos circulando por la calle con los faros encendidos. */
export class Traffic extends Entity {
  constructor(stalls) {
    super('Traffic');
    const rng = new Rng(31);
    this.parked = []; this.moving = []; this.colliders = [];
    // estacionados (de frente al edificio)
    stalls.forEach((s, i) => {
      if (i === 3 || i === 6) return; // huecos libres
      const car = new Car({ type: rng.pick(TYPES), color: rng.pick(PALETTE) });
      car.group.position.set(s.x, 0.15, s.z + rng.range(-0.3, 0.3));
      car.group.rotation.y = -Math.PI / 2 + rng.range(-0.05, 0.05) + (rng.next() < 0.5 ? 0 : Math.PI);
      this.group.add(car.group); this.parked.push(car);
      this.colliders.push({ x: s.x, z: s.z, r: 2.1 });
    });
    // circulando (carril cercano va hacia +x, el lejano hacia -x)
    const R = CONFIG.road;
    const specs = [
      { dir: 1, lane: -R.width * 0.22, x: -180, speed: 9, lights: true },
      { dir: -1, lane: R.width * 0.22, x: 140, speed: 7.5, lights: true },
      { dir: 1, lane: -R.width * 0.22, x: -330, speed: 11, lights: false },
      { dir: -1, lane: R.width * 0.22, x: 260, speed: 8.5, lights: false },
    ];
    for (const sp of specs) {
      const car = new Car({ type: rng.pick(TYPES), color: rng.pick(PALETTE), lights: sp.lights });
      car.group.position.set(sp.x, 0.15, R.z + sp.lane);
      car.group.rotation.y = sp.dir > 0 ? 0 : Math.PI;
      this.group.add(car.group);
      this.moving.push({ car, ...sp });
    }
  }

  update(dt) {
    for (const m of this.moving) {
      const p = m.car.group.position;
      p.x += m.dir * m.speed * dt;
      m.car.spin(m.speed * dt);
      if (m.dir > 0 && p.x > 380) p.x = -380;
      if (m.dir < 0 && p.x < -380) p.x = 380;
    }
  }
}

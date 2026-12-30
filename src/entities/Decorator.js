import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { Gifts } from './Seating.js';
import { Nativity } from './Nativity.js';
import { Rng } from '../utils/math.js';
import { Garland, makeWreath } from './Garland.js';

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Decora la facultad: guirnaldas con lazos y luces en cornisas y barandas, coronas en los accesos,
 * y árboles de Navidad dentro de los halls. Usa rayos contra el modelo para encontrar pisos y paredes,
 * así no depende de coordenadas "a ojo".
 */
export class Decorator extends Entity {
  constructor(colliders, lightDefs) {
    super('Decorator');
    this.c = colliders;
    this.garlands = []; this.gifts = []; this.wreaths = []; this.nativity = undefined;
    this._cornisas();
    this._escalinata();
    this._coronasAcceso();
    this._interiores(lightDefs);
  }

  /** Guirnaldas colgando del borde frontal de cada losa y del pretil de la azotea. */
  _cornisas() {
    // y = altura de la cara frontal de cada losa / pretil; la guirnalda sigue el contorno real de la fachada
    const edges = [8.25, 12.5, 16.65, 22.0];
    const strands = [];
    for (const ey of edges) {
      let run = [];
      for (let x = -17.2; x <= 18.9; x += 2.2) {
        const hit = this.c.cast(new THREE.Vector3(x, ey, 14), new THREE.Vector3(0, 0, -1), 40);
        if (hit && hit.point.z > -9 && hit.normal.z > 0.5) run.push(new THREE.Vector3(x, ey - 0.12, hit.point.z + 0.09));
        else { if (run.length > 1) strands.push(run); run = []; }
      }
      if (run.length > 1) strands.push(run);
    }
    const g = new Garland(strands, { sag: 0.4, bowEvery: 1, bulbSpacing: 0.5, seed: 5 });
    this.group.add(g.group); this.garlands.push(g);
  }

  /** Guirnaldas siguiendo las tres barandas de la escalinata. */
  _escalinata() {
    const strands = [-6.25, -3.7, -1.2].map((x) => [new THREE.Vector3(x, 0.95, 6.5), new THREE.Vector3(x, 3.05, 3.0), new THREE.Vector3(x, 5.15, -0.55)]);
    const g = new Garland(strands, { sag: 0.12, bowEvery: 1, bulbSpacing: 0.4, seed: 8 });
    this.group.add(g.group); this.garlands.push(g);
  }

  /** Coronas sobre el vidrio/paredes del acceso principal (se buscan con rayos desde la plaza). */
  _coronasAcceso() {
    const dir = new THREE.Vector3(0, 0, -1);
    for (const [x, y] of [[-5.7, 5.4], [-1.75, 5.4], [-3.8, 6.9], [2.0, 5.4], [-9.5, 5.6], [-12.5, 5.6]]) {
      const hit = this.c.cast(new THREE.Vector3(x, y, 9), dir, 25);
      if (hit && hit.point.z > -8) this._placeWreath(hit.point, hit.normal, 0.5);
    }
  }

  _placeWreath(point, normal, r) {
    const w = makeWreath(r);
    w.position.copy(point).addScaledVector(normal, r * 0.3 + 0.02);
    w.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    this.group.add(w); this.wreaths.push(w);
  }

  _interiores(lightDefs) {
    const wanted = ['P1_Hall de circ', 'P2_Hall de circ', 'P3_Hall de circ', 'P4_Hall de circ', 'P2_Aula este', 'P1_Aula 01'];
    for (const key of wanted) {
      const d = lightDefs.find((l) => l.nombre.startsWith(key));
      if (!d) continue;
      const [lx, ly, lz] = d.pos;
      const floor = this.c.cast(new THREE.Vector3(lx, ly - 0.6, lz), new THREE.Vector3(0, -1, 0), 6);
      if (!floor) continue;
      const fy = floor.point.y;
      const first = this.nativity === undefined;
      const spot = this._clearSpot(lx, lz, fy, first ? 2.1 : 0.9);
      if (spot) {
        if (first) {
          // 1er piso: el nacimiento, de cara a quien entra por la puerta principal
          // junto a la puerta principal, pegado al muro oeste del hall y mirando hacia el pasillo de entrada
          this.nativity = new Nativity();
          const nx = -5.8, nz = -10.7;
          this.nativity.group.position.set(nx, fy, nz);
          this.nativity.group.rotation.y = Math.PI / 2;
          this.nativity.group.scale.setScalar(0.72);
          this.group.add(this.nativity.group);
          this.c.addCircles([-11.8, -10.7, -9.6].map((z) => ({ x: nx, z, r: 0.75 })));
        } else {
          // demás pisos: unos pocos regalos pequeños
          const gifts = new Gifts(new THREE.Vector3(spot.x, fy, spot.z), 5, new Rng(70 + this.gifts.length));
          gifts.group.scale.setScalar(0.55);
          this.group.add(gifts.group); this.gifts.push(gifts);
        }
        // coronas en las paredes cercanas
        for (const dir of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, 1)]) {
          const hit = this.c.cast(new THREE.Vector3(spot.x, fy + 1.9, spot.z), dir, 12);
          if (hit && Math.abs(hit.normal.y) < 0.3) this._placeWreath(hit.point, hit.normal, 0.38);
        }
      }
    }
  }

  /** Busca un punto cercano con holgura horizontal suficiente (sin muros ni muebles). */
  _clearSpot(cx, cz, fy, clear) {
    const dirs = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(Math.cos(i * Math.PI / 4), 0, Math.sin(i * Math.PI / 4)));
    for (let r = 0; r <= 7; r += 0.75) for (let a = 0; a < (r ? 12 : 1); a++) {
      const x = cx + Math.cos((a / 12) * Math.PI * 2) * r, z = cz + Math.sin((a / 12) * Math.PI * 2) * r;
      const g = this.c.cast(new THREE.Vector3(x, fy + 1.5, z), new THREE.Vector3(0, -1, 0), 2.5);
      if (!g || Math.abs(g.point.y - fy) > 0.15) continue;
      let ok = true;
      for (const h of [fy + 0.4, fy + 1.4]) for (const d of dirs) {
        const hit = this.c.cast(new THREE.Vector3(x, h, z), d, clear);
        if (hit) { ok = false; break; }
        if (!ok) break;
      }
      if (ok) return { x, z };
    }
    return null;
  }

  setLevel(k) {
    this.garlands.forEach((g) => g.setLevel(k));
    this.wreaths.forEach((w) => w.userData.bulbMat.color.set(0xffc880).multiplyScalar(0.4 + 2.2 * k));
  }

  update(dt, time) { this.nativity?.update(dt, time); }
}

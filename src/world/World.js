import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Rng } from '../utils/math.js';
import { Atmosphere } from './Atmosphere.js';
import { Terrain } from './Terrain.js';
import { Forest, makeIsFree } from './Forest.js';
import { Faculty } from '../entities/Faculty.js';
import { InteriorLights } from '../entities/InteriorLights.js';
import { Campfire } from '../entities/Campfire.js';
import { Crowd } from '../entities/Crowd.js';
import { Traffic } from '../entities/Traffic.js';
import { StreetLamps } from '../entities/StreetLamps.js';
import { StringLights } from '../entities/StringLights.js';
import { ChristmasTree } from '../entities/ChristmasTree.js';
import { Snow } from '../entities/Snow.js';
import { logBench } from '../entities/Seating.js';
import { Sign } from '../entities/Sign.js';
import { Decorator } from '../entities/Decorator.js';
import { terrainHeight } from './Heightfield.js';

/**
 * Ensambla todas las entidades de la escena y las registra en el Engine.
 * Es el único lugar que conoce la disposición global (posiciones) del mundo.
 */
export class World {
  constructor(engine, colliders) {
    this.engine = engine;
    this.colliders = colliders;
    this.colliders.setHeightFn(terrainHeight);
    this.trees = []; this.uplights = [];
    this.firePos = new THREE.Vector3(CONFIG.fire.x, 0, CONFIG.fire.z);
  }

  build({ gltf, lights, people }) {
    const e = this.engine;
    this.atmosphere = e.add(new Atmosphere(e.scene, e.renderer));
    this.terrain = e.add(new Terrain());

    this.faculty = e.add(new Faculty().setModel(gltf));
    this.colliders.setMesh(this.faculty.collider);
    this.colliders.doors = this.faculty.doors;
    if (this.faculty.elevator) { this.colliders.lift = this.faculty.elevator; this.faculty.elevator.onMessage = (t) => this.onMessage?.(t); }
    this.decor = e.add(new Decorator(this.colliders, lights));
    this.interior = e.add(new InteriorLights(lights, { size: 8, scale: 0.24, distance: 18 }));

    this.forest = e.add(new Forest(makeIsFree()));
    this.colliders.addCircles(this.forest.trunks);

    this._plazaProps();
    this.sign = e.add(new Sign({ position: new THREE.Vector3(-10.2, 0, 1.9) }));
    this._christmas();

    this._facadeUplights();

    this.fire = e.add(new Campfire(this.firePos, { scale: 1.15 }));
    this.colliders.addCircles(this.fire.colliders);
    this.crowd = e.add(new Crowd(this.firePos, people));
    this.colliders.addCircles(this.crowd.colliders);

    this.traffic = e.add(new Traffic(this.terrain.parkingStalls));
    this.colliders.addCircles(this.traffic.colliders);

    this._lamps();
    this.snow = e.add(new Snow({ fire: this.firePos }));
    this.setMood(this.atmosphere.mood);
  }

  /** Reflectores arquitectónicos al pie de la fachada (luz cálida y fría) para que el edificio no se pierda de noche. */
  _facadeUplights() {
    const mk = (color, intensity, x, z, tx, ty, tz) => {
      const l = new THREE.SpotLight(color, intensity, 70, 0.85, 0.8, 1.2);
      l.position.set(x, 0.4, z); l.target.position.set(tx, ty, tz);
      this.engine.scene.add(l, l.target);
      l.userData.base = intensity; this.uplights.push(l);
      return l;
    };
    mk(0xffd9a8, 120, -6, 13, -6, 12, -2);
    mk(0x9fc4ff, 100, 10, 12, 8, 10, -2);
    mk(0xffd9a8, 80, -16, 6, -12, 10, -2);
  }

  _plazaProps() {
    const rng = new Rng(61);
    // troncos-banco a lo largo del sendero
    for (const z of [-2, 11]) for (const s of [-1, 1]) {
      const b = logBench(2.2); b.position.set(CONFIG.fire.x + s * 3.6, 0, z); b.rotation.y = Math.PI / 2 + rng.range(-0.1, 0.1);
      this.engine.scene.add(b);
    }
  }

  _lamps() {
    const P = CONFIG.plaza, R = CONFIG.road, F = CONFIG.fire;
    const spots = [];
    for (let x = P.minX + 3; x <= P.maxX; x += 18) spots.push({ x, z: P.maxZ - 1.2, rot: Math.PI / 2 * 0 + Math.PI / 2 * 0 });
    for (let x = -120; x <= 120; x += 30) spots.push({ x, z: R.z - R.width / 2 - 2.2, rot: -Math.PI / 2 });
    for (let x = -120; x <= 120; x += 30) spots.push({ x: x + 15, z: R.z + R.width / 2 + 2.2, rot: Math.PI / 2 });
    // alrededor del claro de la fogata
    for (let i = 0; i < 5; i++) { const a = 0.9 + i * 0.95, r = F.clearingRadius + 1.5; spots.push({ x: F.x + Math.cos(a) * r, z: F.z + Math.sin(a) * r, rot: -a + Math.PI, h: 6 }); }
    // parqueo
    for (const x of [CONFIG.parking.minX + 8, CONFIG.parking.maxX - 8]) spots.push({ x, z: CONFIG.parking.maxZ + 0.5, rot: Math.PI / 2 });
    this.lamps = this.engine.add(new StreetLamps(spots));
    this.colliders.addCircles(this.lamps.colliders);
    this.lampLights = this.engine.add(new InteriorLights(this.lamps.lightDefs, { size: 3, scale: 0.6, distance: 28 }));
  }

  _christmas() {
    const F = CONFIG.fire, P = CONFIG.plaza, e = this.engine;
    // árbol principal junto a la fogata y dos árboles flanqueando la escalinata
    const main = e.add(new ChristmasTree({ height: 13, position: new THREE.Vector3(F.x - 5, 0, F.z + 19), seed: 3 }));
    this.trees.push(main);
    this.colliders.addCircles([{ x: F.x - 5, z: F.z + 19, r: 2.2 }]);
    for (const x of [-14, 8]) {
      this.trees.push(e.add(new ChristmasTree({ height: 6, position: new THREE.Vector3(x, 0, P.maxZ - 5), seed: 20 + x, light: false })));
      this.colliders.addCircles([{ x, z: P.maxZ - 5, r: 1.4 }]);
    }
    // postes de madera alrededor de la fogata + guirnaldas
    const poles = [], n = 9, R = 15.5;
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.3, x = F.x + Math.cos(a) * R, z = F.z + Math.sin(a) * R;
      if (z < F.z - 8 && Math.abs(x - F.x) < 5) continue;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 8), wood);
      p.position.set(x, 3.1, z); p.castShadow = true; e.scene.add(p);
      poles.push(new THREE.Vector3(x, 6.0, z));
      this.colliders.addCircles([{ x, z, r: 0.3 }]);
    }
    const strands = [];
    for (let i = 0; i < poles.length; i++) {
      const a = poles[i], b = poles[(i + 1) % poles.length];
      if (a.distanceTo(b) < 20) strands.push([a, b]);
    }
    // guirnalda desde el árbol hasta el poste más cercano y a lo largo de la plaza
    const front = [];
    for (let x = P.minX + 2; x <= P.maxX - 2; x += 9) front.push(new THREE.Vector3(x, 5.6, P.maxZ - 1.4));
    const lampStrand = [];
    for (let i = 0; i < front.length; i++) lampStrand.push(front[i]);
    strands.push(lampStrand);
    // fachada: luces siguiendo el borde del balcón del 1er piso y de la escalinata
    const B = CONFIG.building;
    strands.push([new THREE.Vector3(B.minX + 1, 4.0, 0.3), new THREE.Vector3(-8, 4.1, 0.9), new THREE.Vector3(-3.7, 4.2, 1.0), new THREE.Vector3(1, 4.1, 0.9), new THREE.Vector3(B.maxX - 1, 4.0, 0.3)]);
    this.strings = e.add(new StringLights(strands, { spacing: 0.5, sag: 0.9 }));
    void main;
  }

  /** Hora del día (0 día · 0.5 atardecer · 1 noche): ajusta cielo y todas las luces artificiales. */
  setMood(t) {
    this.atmosphere.setMood(t);
    const k = this.atmosphere.dark;
    this.fire.setLevel(k);
    this.lamps.setLevel(k);
    this.strings.setLevel(k);
    this.trees.forEach((tr) => tr.setLevel(k));
    this.lampLights.level = k;
    this.interior.level = 0.55 + 0.45 * k;
    this.faculty.setLevel(k);
    this.decor.setLevel(k);
    this.sign.setLevel(k);
    this.uplights.forEach((l) => { l.intensity = l.userData.base * k; });
    this.engine.postfx.bloom.strength = 0.22 + 0.22 * k;
  }

  /** Tecla E: abre/cierra la puerta más cercana. */
  interact() {
    const cam = this.engine.camera, dir = new THREE.Vector3();
    cam.getWorldDirection(dir);
    const feet = new THREE.Vector3(cam.position.x, cam.position.y - 1.6, cam.position.z);
    if (this.faculty.elevator?.interact(feet)) return true;
    return this.faculty.doors.interact(cam.position, dir);
  }

  /** Clic en walk: botones de la cabina. */
  click() { return !!this.faculty.elevator?.clickButton(this.engine.camera); }

  /** Teclas 0-4 dentro de la cabina del ascensor. */
  elevatorKey(k) {
    const cam = this.engine.camera;
    return !!this.faculty.elevator?.press(new THREE.Vector3(cam.position.x, cam.position.y - 1.6, cam.position.z), k);
  }

  setShadows(on) {
    this.engine.renderer.shadowMap.enabled = on;
    this.atmosphere.setShadows(on);
    this.fire.setShadows(on);
    this.engine.scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => (m.needsUpdate = true)); } });
  }
}

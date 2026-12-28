import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { TextureFactory } from '../core/TextureFactory.js';
import { CONFIG } from '../config.js';
import { Rng, fbm, smoothstep } from '../utils/math.js';
import { terrainHeight } from './Heightfield.js';

/**
 * Suelo del campus: césped con escarcha, plaza de losetas frente a la facultad,
 * claro de tierra para la fogata, calle con líneas, estacionamiento, veredas y cordillera.
 */
export class Terrain extends Entity {
  constructor() {
    super('Terrain');
    this._ground();
    this._plaza();
    this._clearing();
    this._road();
    this._parking();
    this._mountains();
    this._grassTufts();
  }

  _mat(opts) { return new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, ...opts }); }

  _ground() {
    const size = 1400, seg = 330;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, terrainHeight(x, z));
    }
    geo.computeVertexNormals();
    const uv = geo.attributes.uv;
    this.ground = new THREE.Mesh(geo, this._mat({ map: TextureFactory.grass(), color: 0xd0d8e0 }));
    this.ground.receiveShadow = true;
    this.group.add(this.ground);
    void uv;
  }

  _slab(minX, maxX, minZ, maxZ, y, h, mat, repeat) {
    const w = maxX - minX, d = maxZ - minZ;
    const geo = new THREE.BoxGeometry(w, h, d);
    if (repeat) {
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / repeat, uv.getY(i) * d / repeat);
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set((minX + maxX) / 2, y - h / 2, (minZ + maxZ) / 2);
    m.receiveShadow = true; m.castShadow = false;
    this.group.add(m);
    return m;
  }

  _plaza() {
    const P = CONFIG.plaza;
    const tex = TextureFactory.pavers().clone();
    tex.needsUpdate = true; tex.repeat.set(1, 1);
    const mat = this._mat({ map: tex, roughness: 0.55, metalness: 0.05 });
    // el UV de _slab escala la textura por metro (1 loseta grande = 4 m)
    this._slab(P.minX, P.maxX, P.minZ, P.maxZ, 0.0, 0.3, mat, 4);
    // bordillos
    const curb = this._mat({ color: 0x8b8e96, roughness: 0.7 });
    this._slab(P.minX, P.maxX, P.maxZ, P.maxZ + 0.35, 0.12, 0.3, curb);
    this._slab(P.minX - 0.35, P.minX, P.minZ, P.maxZ + 0.35, 0.12, 0.3, curb);
    this._slab(P.maxX, P.maxX + 0.35, P.minZ, P.maxZ + 0.35, 0.12, 0.3, curb);
  }

  _clearing() {
    const F = CONFIG.fire, r = F.clearingRadius;
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(r * 2, r * 2),
      new THREE.MeshStandardMaterial({ map: TextureFactory.dirtDisc(), transparent: true, roughness: 1, depthWrite: false }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(F.x, 0.03, F.z);
    disc.receiveShadow = true;
    this.group.add(disc);

    // sendero de grava desde la plaza hasta el claro
    const path = this._mat({ map: TextureFactory.concrete(), color: 0x9a8c7c, roughness: 1 });
    const P = CONFIG.plaza, zj = P.minZ + 4; // el sendero sube hasta la plaza y entra por su borde oeste
    this._slab(F.x - 2.2, F.x + 2.2, F.z + r * 0.55, zj + 2.2, 0.04, 0.1, path, 2).name = 'sendero';
    this._slab(F.x + 2.2, P.minX, zj - 2.2, zj + 2.2, 0.04, 0.1, path, 2).name = 'sendero2';
  }

  _road() {
    const R = CONFIG.road;
    const asphalt = this._mat({ map: TextureFactory.asphalt(), roughness: 0.82, metalness: 0.05 });
    const z0 = R.z - R.width / 2, z1 = R.z + R.width / 2;
    this._slab(-600, 600, z0, z1, 0.0, 0.3, asphalt);
    const kerb = this._mat({ color: 0xc9b24a, roughness: 0.8 });
    this._slab(-600, 600, z0 - 0.35, z0, 0.14, 0.3, kerb);
    this._slab(-600, 600, z1, z1 + 0.35, 0.14, 0.3, kerb);
    this._slab(-600, 600, z0 - 3.35, z0 - 0.35, 0.1, 0.3, this._mat({ color: 0x777b84, roughness: 0.8 }));

    // línea central discontinua (instanciada)
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(3, 0.02, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xf2d34a, roughness: 0.6 }), 160);
    const mtx = new THREE.Matrix4();
    for (let i = 0; i < 160; i++) { mtx.makeTranslation(-320 + i * 4, 0.01, R.z); dash.setMatrixAt(i, mtx); }
    dash.receiveShadow = true;
    this.group.add(dash);
  }

  _parking() {
    const K = CONFIG.parking;
    const asphalt = this._mat({ map: TextureFactory.asphalt().clone(), roughness: 0.8 });
    asphalt.map.needsUpdate = true;
    this._slab(K.minX, K.maxX, K.minZ, K.maxZ, 0.0, 0.3, asphalt, 6);
    // líneas de las plazas
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.6 });
    const stalls = 8, w = (K.maxX - K.minX - 4) / stalls;
    const lines = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.02, 5), lineMat, stalls + 1);
    const mtx = new THREE.Matrix4();
    for (let i = 0; i <= stalls; i++) {
      mtx.makeTranslation(K.minX + 2 + i * w, 0.012, K.minZ + 3.2); lines.setMatrixAt(i, mtx);
    }
    this.group.add(lines);
    this.parkingStalls = Array.from({ length: stalls }, (_, i) => ({
      x: K.minX + 2 + (i + 0.5) * w, z: K.minZ + 3.4,
    }));
  }

  /** Cordillera lejana: anillo de picos con nieve, difuminado por la niebla. */
  _mountains() {
    const R = CONFIG.mountainRadius, seg = 220, rows = 6;
    const pos = [], col = [], idx = [];
    const rng = new Rng(404);
    const lo = new THREE.Color(0x1a2238), hi = new THREE.Color(0x4b5878), snow = new THREE.Color(0xdbe6ff);
    const tmp = new THREE.Color();
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const ridge = fbm(Math.cos(a) * 3.2 + 7, Math.sin(a) * 3.2 + 7, 5, 12);
        const peak = 30 + Math.pow(ridge, 2.0) * 150;
        const rad = R + (1 - t) * 160 + rng.range(-6, 6);
        const y = peak * Math.pow(t, 1.15) - 6;
        pos.push(Math.cos(a) * rad, y, Math.sin(a) * rad);
        tmp.copy(lo).lerp(hi, Math.min(1, t * 1.1));
        if (y > 70) tmp.lerp(snow, smoothstep(70, 130, y));
        col.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide,
    }));
    m.frustumCulled = false;
    this.mountains = m;
    this.group.add(m);
  }

  /** Mechones de pasto en cruz (instanciados) con balanceo por viento en el shader. */
  _grassTufts() {
    const n = 14000, rng = new Rng(9);
    const plane = new THREE.PlaneGeometry(1.1, 0.8); plane.translate(0, 0.4, 0);
    const p2 = plane.clone().rotateY(Math.PI / 2);
    const geo = mergeSimple([plane, p2]);
    const mat = new THREE.MeshStandardMaterial({
      map: TextureFactory.grassBlade(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, color: 0x9bb89a,
    });
    const uTime = { value: 0 };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         float sway = sin(uTime*1.6 + instanceMatrix[3].x*0.7 + instanceMatrix[3].z*0.5) * 0.08 * position.y;
         transformed.x += sway; transformed.z += sway*0.6;`);
    };
    this._grassTime = uTime;
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    let c = 0;
    const F = CONFIG.fire, P = CONFIG.plaza, K = CONFIG.parking, R = CONFIG.road, B = CONFIG.building;
    while (c < n) {
      const x = rng.range(-150, 150), z = rng.range(-150, 150);
      const inBuilding = x > B.minX - 6 && x < B.maxX + 6 && z < 2 && z > B.backZ - 6;
      const inPlaza = x > P.minX - 1 && x < P.maxX + 1 && z > P.minZ - 1 && z < P.maxZ + 1;
      const inPark = x > K.minX - 1 && x < K.maxX + 1 && z > K.minZ - 1 && z < K.maxZ + 1;
      const inRoad = Math.abs(z - R.z) < R.width / 2 + 4;
      const nearFire = Math.hypot(x - F.x, z - F.z) < F.clearingRadius * 0.85;
      const zj = P.minZ + 4;
      const onPath = (Math.abs(x - F.x) < 2.6 && z > F.z && z < zj + 2.6) || (x > F.x && x < P.minX && Math.abs(z - zj) < 2.6);
      if (inBuilding || inPlaza || inPark || inRoad || nearFire || onPath) continue;
      const sc = rng.range(0.6, 1.5);
      p.set(x, terrainHeight(x, z), z); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rng.range(0, Math.PI * 2)); s.set(sc, sc * rng.range(0.7, 1.3), sc);
      m4.compose(p, q, s); mesh.setMatrixAt(c++, m4);
    }
    mesh.receiveShadow = false; mesh.castShadow = false;
    this.group.add(mesh);
  }

  update(dt, time) { this._grassTime.value = time; }
}

function mergeSimple(geos) {
  // fusiona geometrías con mismos atributos (posición, normal, uv)
  let off = 0; const pos = [], nor = [], uv = [], idx = [];
  for (const g of geos) {
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
    for (const i of g.index.array) idx.push(i + off);
    off += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { Entity } from '../core/Entity.js';
import { components, extract } from './Doors.js';

export const FLOOR_Y = [0, 4.2, 8.4, 12.6, 16.8];
const FLOOR_LABEL = ['S', '1', '2', '3', '4'];
const FLOOR_NAME = ['Sótano', '1er piso', '2do piso', '3er piso', '4to piso'];

// Geometría del núcleo del ascensor (coordenadas Three, medidas del modelo)
const WALL = { x0: 2.9, x1: 3.1, z0: -25.22, z1: -22.14 };
const DOOR = { z0: -24.3, z1: -23.06, h: 2.18 };
const CAB = { x0: 3.2, x1: 5.7, z0: -24.63, z1: -22.73, h: 2.3 };
const ZC = (DOOR.z0 + DOOR.z1) / 2;

/**
 * Paso 1 (antes del colisionador): abre en el muro del núcleo un vano por piso y separa las
 * hojas de las puertas de acero para animarlas. Devuelve null si el modelo no trae el núcleo.
 */
export function prepareElevator(model) {
  model.updateMatrixWorld(true);
  const core = model.getObjectByName('Nucleo_Ascensor_1'), steel = model.getObjectByName('Nucleo_Ascensor_2');
  if (!core || !steel) return null;

  // 1) muro oeste del núcleo → con vanos
  const wall = components(core).find((c) => c.box.min.x > 2.85 && c.box.max.x < 3.15 && c.box.getSize(new THREE.Vector3()).z > 2.5);
  if (wall) {
    const drop = new Set(wall.tris), n = core.geometry.index.count / 3, keep = [];
    for (let t = 0; t < n; t++) if (!drop.has(t)) keep.push(t);
    const old = core.geometry; core.geometry = extract(old, keep); old.dispose();
    const add = (z0, z1, y0, y1) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(WALL.x1 - WALL.x0, y1 - y0, z1 - z0), core.material);
      m.position.set((WALL.x0 + WALL.x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      m.castShadow = m.receiveShadow = true; core.parent.add(m);
    };
    add(WALL.z0, DOOR.z0, 0, 24); add(DOOR.z1, WALL.z1, 0, 24);
    FLOOR_Y.forEach((f, i) => add(DOOR.z0, DOOR.z1, f + DOOR.h, i < 4 ? FLOOR_Y[i + 1] : 24));
  }

  // 2) hojas de puerta (acero)
  const leaves = [], drop = new Set();
  for (const c of components(steel)) {
    const s = c.box.getSize(new THREE.Vector3());
    if (s.y > 2.0 && s.y < 2.3 && s.x < 0.08 && c.box.min.y < 17.5) {
      const floor = Math.round(c.box.min.y / 4.2);
      const center = c.box.getCenter(new THREE.Vector3());
      leaves.push({ geo: extract(steel.geometry, c.tris).applyMatrix4(steel.matrixWorld), mat: steel.material, floor, dir: center.z > ZC ? 1 : -1 });
      c.tris.forEach((t) => drop.add(t));
    }
  }
  const n = steel.geometry.index.count / 3, keep = [];
  for (let t = 0; t < n; t++) if (!drop.has(t)) keep.push(t);
  const old = steel.geometry; steel.geometry = extract(old, keep); old.dispose();
  return { leaves };
}

/** Ascensor funcional: cabina con espejo, puertas telescópicas, 5 paradas. */
export class Elevator extends Entity {
  constructor(data) {
    super('Elevator');
    this.y = FLOOR_Y[1]; this.floor = 1; this.target = 1; this.state = 'idle';
    this.door = 0; this.atFloor = 1; this.dy = 0; this.idleT = 0;
    this.onMessage = null;

    // puertas de los pisos
    this.shaftLeaves = data.leaves.map((l) => {
      const m = new THREE.Mesh(l.geo, l.mat); m.castShadow = true; m.receiveShadow = true;
      this.group.add(m); return { mesh: m, floor: l.floor, dir: l.dir };
    });

    // cabina
    const cab = this.cab = new THREE.Group(); this.group.add(cab);
    const steel = new THREE.MeshStandardMaterial({ color: 0xb4bac0, metalness: 0.85, roughness: 0.32, envMapIntensity: 1.6 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.4, roughness: 0.5 });
    const floorM = new THREE.MeshStandardMaterial({ color: 0x4c4f55, metalness: 0.3, roughness: 0.25, envMapIntensity: 1.2 });
    const box = (x0, x1, y0, y1, z0, z1, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = true; m.receiveShadow = true; cab.add(m); return m;
    };
    box(CAB.x0, CAB.x1, -0.08, 0, CAB.z0, CAB.z1, floorM);                      // piso (cara superior = y de la cabina)
    box(CAB.x0, CAB.x1, CAB.h, CAB.h + 0.06, CAB.z0, CAB.z1, steel);            // techo
    box(CAB.x1 - 0.05, CAB.x1, 0, CAB.h, CAB.z0, CAB.z1, steel);                // fondo
    box(CAB.x0, CAB.x1, 0, CAB.h, CAB.z0, CAB.z0 + 0.05, steel);                // lateral
    box(CAB.x0, CAB.x1, 0, CAB.h, CAB.z1 - 0.05, CAB.z1, steel);                // lateral
    box(CAB.x0, CAB.x0 + 0.05, 0, CAB.h, CAB.z0, DOOR.z0, steel);               // frente (jambas)
    box(CAB.x0, CAB.x0 + 0.05, 0, CAB.h, DOOR.z1, CAB.z1, steel);
    box(CAB.x0, CAB.x0 + 0.05, DOOR.h, CAB.h, DOOR.z0, DOOR.z1, steel);         // dintel
    // zócalo y pasamanos
    for (const z of [CAB.z0 + 0.05, CAB.z1 - 0.05]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, CAB.x1 - CAB.x0 - 0.5, 8), steel);
      bar.rotation.z = Math.PI / 2; bar.position.set((CAB.x0 + CAB.x1) / 2, 0.95, z + (z < ZC ? 0.06 : -0.06)); cab.add(bar);
    }
    // luz de techo
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff4e0).multiplyScalar(2.2), toneMapped: false }));
    panel.rotation.x = Math.PI / 2; panel.position.set(4.45, CAB.h - 0.005, ZC); cab.add(panel);
    this.light = new THREE.PointLight(0xfff0d8, 7, 6, 2); this.light.position.set(4.45, CAB.h - 0.35, ZC); cab.add(this.light);

    // ESPEJO real (reflector) en el fondo
    this.mirror = new Reflector(new THREE.PlaneGeometry(1.7, 1.45), { color: 0xd4dce2, textureWidth: 640, textureHeight: 560, clipBias: 0.003 });
    this.mirror.rotation.y = -Math.PI / 2; this.mirror.position.set(CAB.x1 - 0.055, 1.28, ZC); cab.add(this.mirror);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x8f959b, metalness: 0.9, roughness: 0.3 });
    for (const [w, h, y, z] of [[1.78, 0.04, 2.02, 0], [1.78, 0.04, 0.54, 0], [0.04, 1.49, 1.28, 0.87], [0.04, 1.49, 1.28, -0.87]]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.03, h, w), frameMat); f.position.set(CAB.x1 - 0.05, y, ZC + z); if (w < 0.1) f.geometry = new THREE.BoxGeometry(0.03, h, 0.04); cab.add(f);
    }

    // botonera y pantalla de piso
    // botonera numerada en DOS columnas, a la derecha de la puerta (mirando hacia afuera), botones azules
    const zc = CAB.z0 + 0.19;
    box(CAB.x0 + 0.05, CAB.x0 + 0.09, 0.84, 1.5, zc - 0.125, zc + 0.125, dark);
    this.buttons = []; this.rings = [];
    const labelTex = (txt) => {
      const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
      g.fillStyle = '#bcd6ff'; g.beginPath(); g.arc(48, 48, 46, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0b2a66'; g.font = 'bold 58px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 48, 52);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    };
    // filas de abajo hacia arriba: (S, 1) · (2, 3) · (4)
    FLOOR_LABEL.forEach((lab, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const y = 0.95 + row * 0.2, z = zc + (col ? -1 : 1) * 0.055;
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.04, 24), new THREE.MeshBasicMaterial({ map: labelTex(lab), toneMapped: false }));
      face.rotation.y = Math.PI / 2; face.position.set(CAB.x0 + 0.102, y, z); face.userData.floor = i; cab.add(face); this.buttons.push(face);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 6, 28), new THREE.MeshBasicMaterial({ color: 0x1b4fae, toneMapped: false }));
      ring.rotation.y = Math.PI / 2; ring.position.set(CAB.x0 + 0.1, y, z); cab.add(ring); this.rings.push(ring);
    });
    this.dispCanvas = document.createElement('canvas'); this.dispCanvas.width = 128; this.dispCanvas.height = 64;
    this.dispTex = new THREE.CanvasTexture(this.dispCanvas); this.dispTex.colorSpace = THREE.SRGBColorSpace;
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.12), new THREE.MeshBasicMaterial({ map: this.dispTex, toneMapped: false }));
    disp.rotation.y = Math.PI / 2; disp.position.set(CAB.x0 + 0.055, DOOR.h + 0.08, ZC); cab.add(disp);
    this._drawDisplay(1);

    // puertas de la cabina
    this.cabLeaves = [-1, 1].map((dir) => {
      const z0 = dir < 0 ? DOOR.z0 : ZC, z1 = dir < 0 ? ZC : DOOR.z1;
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, DOOR.h, z1 - z0), steel);
      m.position.set(CAB.x0 + 0.075, DOOR.h / 2, (z0 + z1) / 2); m.castShadow = true; cab.add(m); return { mesh: m, dir };
    });
    this._apply();
  }

  _drawDisplay(i) {
    const g = this.dispCanvas.getContext('2d');
    g.fillStyle = '#0a0d10'; g.fillRect(0, 0, 128, 64);
    g.fillStyle = '#ff8a2a'; g.font = 'bold 46px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const arrow = this.state === 'moving' ? (this.target > this.floor ? '▲' : '▼') : '';
    g.fillText(FLOOR_LABEL[i] + arrow, 64, 34); this.dispTex.needsUpdate = true;
  }

  get floorIdx() { return Math.round((this.y) / 4.2); }

  _apply() {
    this.cab.position.y = this.y;
    for (const l of this.cabLeaves) l.mesh.position.z = ((l.dir < 0 ? DOOR.z0 + ZC : ZC + DOOR.z1) / 2) + l.dir * 0.58 * this.door;
    for (const l of this.shaftLeaves) {
      const open = l.floor === this.atFloor ? this.door : 0;
      l.mesh.position.z = l.dir * 0.58 * open;
    }
  }

  /* ---------- zona del jugador ---------- */
  inCab(p) { return p.x > CAB.x0 + 0.05 && p.x < CAB.x1 - 0.05 && p.z > CAB.z0 + 0.05 && p.z < CAB.z1 - 0.05 && p.y > this.y - 0.5 && p.y < this.y + CAB.h; }
  nearDoor(p) {
    if (p.x > 2.9 || p.x < 0.6 || Math.abs(p.z - ZC) > 1.6) return -1;
    const i = Math.round(p.y / 4.2);
    return i >= 0 && i < 5 && Math.abs(p.y - FLOOR_Y[i]) < 1.6 ? i : -1;
  }

  /* ---------- órdenes ---------- */
  call(i) {
    if (this.state === 'idle' && this.floor === i && this.door > 0.01 || (this.state === 'opening' && this.floor === i)) return;
    this.target = i;
    if (this.state === 'idle') {
      if (this.floorIdx === i && this.door < 0.01) { this.state = 'opening'; }
      else this.state = this.door > 0.01 ? 'closing' : 'moving';
    }
    this._msg(`Ascensor → ${FLOOR_NAME[i]}`);
  }
  toggleDoor() {
    if (this.state === 'idle') this.state = this.door > 0.5 ? 'closing' : 'opening';
    if (this.state === 'closing' || this.state === 'opening') this.pendingToggle = false;
  }
  _msg(t) { this.onMessage?.(t); }

  /** Tecla E. Devuelve true si el ascensor atendió la acción. */
  interact(p) {
    if (this.inCab(p)) { this.toggleDoor(); this._msg(this.door > 0.5 ? 'Cerrando puertas' : 'Abriendo puertas'); return true; }
    const i = this.nearDoor(p);
    if (i < 0) return false;
    if (this.state === 'idle' && this.floorIdx === i) { this.toggleDoor(); return true; }
    this.call(i); return true;
  }

  /** Teclas 0-4 dentro de la cabina. */
  press(p, key) {
    if (!this.inCab(p) || !/^[0-4]$/.test(key)) return false;
    const i = Number(key);
    if (this.state !== 'idle' && this.state !== 'closing' && this.state !== 'opening') return true;
    if (i === this.floorIdx && this.state === 'idle') { this.toggleDoor(); return true; }
    this.call(i); return true;
  }

  /** Clic del jugador: ¿está mirando un botón de la cabina? */
  clickButton(camera) {
    if (!this.rc) { this.rc = new THREE.Raycaster(); this.rc.far = 3; }
    const feet = new THREE.Vector3(camera.position.x, camera.position.y - 1.6, camera.position.z);
    if (!this.inCab(feet)) return false;
    camera.updateMatrixWorld(true); this.cab.updateMatrixWorld(true);
    this.rc.setFromCamera(new THREE.Vector2(0, 0), camera);
    const hit = this.rc.intersectObjects(this.buttons, false)[0];
    if (!hit) return false;
    this.flash = { i: hit.object.userData.floor, t: 0.35 };
    return this.press(feet, String(hit.object.userData.floor));
  }

  update(dt, time, engine) {
    let prev = this.y;
    if (this.state === 'closing') {
      this.door = Math.max(0, this.door - dt / 1.1);
      if (this.door === 0) { this.atFloor = -1; this.state = this.floorIdx === this.target && Math.abs(this.y - FLOOR_Y[this.target]) < 0.01 ? 'idle' : 'moving'; }
    } else if (this.state === 'moving') {
      const ty = FLOOR_Y[this.target], d = ty - this.y, sp = Math.min(3.2, Math.max(0.5, Math.abs(d) * 1.4));
      this.y += Math.sign(d) * Math.min(Math.abs(d), sp * dt);
      if (Math.abs(ty - this.y) < 1e-4) { this.y = ty; this.floor = this.target; this.atFloor = this.target; this.state = 'opening'; this._msg(`${FLOOR_NAME[this.target]}`); }
      const nf = Math.round(this.y / 4.2); if (nf !== this._shown) { this._shown = nf; this._drawDisplay(Math.max(0, Math.min(4, nf))); }
    } else if (this.state === 'opening') {
      this.atFloor = this.floorIdx;
      this.door = Math.min(1, this.door + dt / 1.1);
      if (this.door === 1) { this.state = 'idle'; this.floor = this.floorIdx; this._drawDisplay(this.floor); this.idleT = 0; }
    } else if (this.door > 0.99) {
      this.idleT += dt;
      const cam = engine?.camera?.position;
      if (this.idleT > 9 && cam && !this.inCab(new THREE.Vector3(cam.x, cam.y - 1.6, cam.z)) && this.nearDoor(new THREE.Vector3(cam.x, cam.y - 1.6, cam.z)) < 0) this.state = 'closing';
    }
    this.dy += this.y - prev;
    this._apply();
    // luces de los botones: piso de destino / pulsado
    if (this.flash) { this.flash.t -= dt; if (this.flash.t <= 0) this.flash = null; }
    this.rings.forEach((r, i) => {
      const on = (i === this.target && this.state !== 'idle') || (this.flash && this.flash.i === i) || (this.state === 'idle' && i === this.floorIdx && this.door > 0.5);
      r.material.color.set(on ? 0x4fa3ff : 0x1b4fae).multiplyScalar(on ? 3 : 1);
    });
    // aviso al entrar en la cabina
    const cp = engine?.camera?.position;
    if (cp) {
      const inside = this.inCab(new THREE.Vector3(cp.x, cp.y - 1.6, cp.z));
      if (inside && !this._wasIn) this._msg('Ascensor: haz clic en un botón (S, 1-4) o pulsa 0-4');
      this._wasIn = inside;
    }
    // el espejo solo se renderiza si la cámara está cerca
    const cam = engine?.camera?.position;
    if (cam) this.mirror.visible = Math.hypot(cam.x - 4.4, cam.z - ZC) < 9 && Math.abs(cam.y - this.y - 1.5) < 5;
  }

  /* ---------- integración con Colliders ---------- */
  groundAt(x, z, fromY) {
    let best = -Infinity;
    if (x > CAB.x0 + 0.05 && x < CAB.x1 - 0.05 && z > CAB.z0 + 0.05 && z < CAB.z1 - 0.05 && fromY >= this.y - 0.1) best = this.y;
    // umbral entre el pasillo y la cabina
    if (x > 2.85 && x < CAB.x0 + 0.06 && z > DOOR.z0 && z < DOOR.z1) {
      for (const f of FLOOR_Y) if (fromY >= f - 0.1 && fromY < f + 2.6) best = Math.max(best, f);
    }
    return best;
  }

  /** Si el jugador quedó atrapado en el foso o en el muro trasero del hueco, lo devuelve a la cabina. */
  rescue(feet) {
    const inShaft = feet.x > 2.97 && feet.x < CAB.x1 + 0.6 && feet.z > CAB.z0 - 0.4 && feet.z < CAB.z1 + 0.4;
    const bad = (feet.y < this.y - 0.3 && feet.y > this.y - 6.5) || (feet.x > CAB.x1 - 0.02 && feet.y > this.y - 6.5 && feet.y < this.y + 2.2);
    if (!inShaft || !bad) return false;
    feet.set(4.45, this.y, ZC); this.dy = 0;
    return true;
  }

  carry(feet) {
    if (this.dy !== 0 && this.inCab({ x: feet.x, y: feet.y - this.dy, z: feet.z })) feet.y += this.dy;
    this.dy = 0;
  }

  resolve(pos, feetY, radius) {
    const r = radius * 0.7 + 0.04;
    const push = (x0, z0, x1, z1) => {
      const sx = x1 - x0, sz = z1 - z0, l2 = sx * sx + sz * sz || 1;
      const t = Math.max(0, Math.min(1, ((pos.x - x0) * sx + (pos.z - z0) * sz) / l2));
      const dx = pos.x - (x0 + sx * t), dz = pos.z - (z0 + sz * t), d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; pos.x += dx * k; pos.z += dz * k; }
    };
    // puertas de los pisos (cerradas salvo donde está la cabina con puertas abiertas)
    FLOOR_Y.forEach((f, i) => {
      if (feetY < f - 0.5 || feetY > f + 2.2) return;
      if (!(this.atFloor === i && this.door > 0.6)) push(2.93, DOOR.z0, 2.93, DOOR.z1);
    });
    if (feetY > this.y - 0.6 && feetY < this.y + 2.2 && pos.x > 2.95 && pos.x < CAB.x1 + 0.3) {
      const x0 = CAB.x0 + 0.03, x1 = CAB.x1 - 0.05, z0 = CAB.z0 + 0.05, z1 = CAB.z1 - 0.05;
      push(x1, z0, x1, z1); push(x0, z0, x1, z0); push(x0, z1, x1, z1);
      push(x0, z0, x0, DOOR.z0); push(x0, DOOR.z1, x0, z1);
      if (this.door < 0.6) push(x0, DOOR.z0, x0, DOOR.z1);
    }
  }
}

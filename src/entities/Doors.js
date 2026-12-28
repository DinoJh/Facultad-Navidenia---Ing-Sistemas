import * as THREE from 'three';

const GROUP_RE = /^(P\d_Puertas|S_Puertas|Puerta_Doble_Sotano|Puerta_Principal_Vidrio)/;
const MAIN_RE = /^Puerta_Principal_Vidrio/;

/** Divide una malla en componentes conexas (vértices soldados por posición). */
export function components(mesh) {
  const g = mesh.geometry, pos = g.attributes.position, idx = g.index;
  const n = (idx ? idx.count : pos.count) / 3;
  const vi = (t, j) => (idx ? idx.getX(t * 3 + j) : t * 3 + j);
  const key = (i) => `${Math.round(pos.getX(i) * 400)},${Math.round(pos.getY(i) * 400)},${Math.round(pos.getZ(i) * 400)}`;
  const parent = new Map();
  const find = (a) => { while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); } return a; };
  const first = [];
  for (let t = 0; t < n; t++) {
    const ks = [0, 1, 2].map((j) => key(vi(t, j)));
    ks.forEach((k) => { if (!parent.has(k)) parent.set(k, k); });
    for (let j = 1; j < 3; j++) { const a = find(ks[0]), b = find(ks[j]); if (a !== b) parent.set(a, b); }
    first.push(ks[0]);
  }
  const groups = new Map(), v = new THREE.Vector3();
  for (let t = 0; t < n; t++) {
    const r = find(first[t]);
    if (!groups.has(r)) groups.set(r, { tris: [], box: new THREE.Box3(), mesh });
    const c = groups.get(r); c.tris.push(t);
    for (let j = 0; j < 3; j++) c.box.expandByPoint(v.fromBufferAttribute(pos, vi(t, j)).applyMatrix4(mesh.matrixWorld));
  }
  return [...groups.values()];
}

/** Copia los triángulos indicados a una geometría nueva (sin índice, todos los atributos). */
export function extract(geo, tris) {
  const out = new THREE.BufferGeometry(), idx = geo.index;
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name], s = a.itemSize, arr = new Float32Array(tris.length * 3 * s);
    let o = 0;
    for (const t of tris) for (let j = 0; j < 3; j++) {
      const i = idx ? idx.getX(t * 3 + j) : t * 3 + j;
      arr[o++] = a.getX(i); if (s > 1) arr[o++] = a.getY(i); if (s > 2) arr[o++] = a.getZ(i); if (s > 3) arr[o++] = a.getW(i);
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, s));
  }
  return out;
}

/**
 * Paso 1 (antes de armar el colisionador): separa del modelo cada hoja de puerta con sus manijas
 * para poder girarla sobre su bisagra. Devuelve los datos; las hojas ya no están en el modelo.
 */
export function extractDoors(model) {
  model.updateMatrixWorld(true);
  const groups = new Map();
  model.traverse((o) => {
    if (!o.isMesh) return;
    const gm = GROUP_RE.exec(o.name); if (!gm) return;
    const g = groups.get(gm[1]) ?? groups.set(gm[1], { leaves: [], handles: [], frames: [], main: MAIN_RE.test(gm[1]), meshes: new Set() }).get(gm[1]);
    const mat = (Array.isArray(o.material) ? o.material[0] : o.material).name || '';
    for (const c of components(o)) {
      const s = c.box.getSize(new THREE.Vector3()), long = Math.max(s.x, s.z), thin = Math.min(s.x, s.z);
      c.mat = mat;
      if (/Madera_Puerta/.test(mat) && s.y > 1.7 && long > 0.55 && long < 2.3 && thin < 0.35) g.leaves.push(c);
      else if (g.main && /Vidrio_Cristal/.test(mat) && s.y > 1.7 && long > 0.6 && long < 1.3) g.leaves.push(c);
      else if (/Acero/.test(mat)) g.handles.push(c);
      else if (/Madera_Oscura|Alucobond/.test(mat)) g.frames.push(c.box);
    }
    g.meshes.add(o);
  });
  const doors = [];
  for (const g of groups.values()) {
    for (const l of g.leaves) {
      l.pieces = [l];
      l.initialOpen = g.main;
    }
    for (const h of g.handles) {
      const box = h.box.clone().expandByScalar(0.14);
      const l = g.leaves.find((x) => x.box.intersectsBox(box));
      if (l) { l.pieces.push(h); h.taken = true; }
    }
    g.leaves.forEach((l) => doors.push({ leaf: l, frames: g.frames }));
  }
  // quitar del modelo las piezas móviles
  const removal = new Map();
  for (const d of doors) for (const p of d.leaf.pieces) { (removal.get(p.mesh) ?? removal.set(p.mesh, new Set()).get(p.mesh)); for (const t of p.tris) removal.get(p.mesh).add(t); }
  for (const d of doors) for (const p of d.leaf.pieces) p.geo = extract(p.mesh.geometry, p.tris).applyMatrix4(p.mesh.matrixWorld);
  for (const [mesh, set] of removal) {
    const n = (mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.attributes.position.count) / 3;
    const keep = []; for (let t = 0; t < n; t++) if (!set.has(t)) keep.push(t);
    const old = mesh.geometry; mesh.geometry = extract(old, keep); old.dispose();
  }
  return doors;
}

/** Puertas interactivas: giran 90° sobre su bisagra con la tecla E. */
export class Doors {
  constructor(data, parent, collider) {
    this.list = [];
    this.ray = new THREE.Raycaster(); this.ray.firstHitOnly = true;
    this.collider = collider;
    this.parent = parent;
    for (const d of data) this._make(d, data);
  }

  _hits(x, y, z) {
    let n = 0; const o = new THREE.Vector3(x, y, z);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      this.ray.set(o, new THREE.Vector3(dx, 0, dz)); this.ray.near = 0; this.ray.far = 0.14;
      if (this.ray.intersectObject(this.collider, false).length) n++;
    }
    return n;
  }

  _make({ leaf, frames }, all = []) {
    const b = leaf.box, s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    const alongX = s.x > s.z;
    const ends = alongX ? [new THREE.Vector2(b.min.x, c.z), new THREE.Vector2(b.max.x, c.z)] : [new THREE.Vector2(c.x, b.min.z), new THREE.Vector2(c.x, b.max.z)];
    const dist = (p) => frames.reduce((m, f) => Math.min(m, f.distanceToPoint(new THREE.Vector3(p.x, c.y, p.y))), 9);
    const dd = ends.map(dist);
    let hingeIdx = Math.abs(dd[0] - dd[1]) > 0.06 ? [dd[0] < dd[1] ? 0 : 1] : [0, 1];
    // puerta doble: cada hoja gira sobre la jamba exterior (el extremo más lejos de su pareja)
    const partner = all.map((o) => o.leaf).find((o) => {
      if (o === leaf) return false;
      const ob = o.box, oc = ob.getCenter(new THREE.Vector3()), os = ob.getSize(new THREE.Vector3());
      if ((os.x > os.z) !== alongX || Math.abs(ob.min.y - b.min.y) > 0.3) return false;
      const par = alongX ? Math.abs(oc.x - c.x) : Math.abs(oc.z - c.z), perp = alongX ? Math.abs(oc.z - c.z) : Math.abs(oc.x - c.x);
      return perp < 0.25 && par > 0.4 && par < 2.2;
    });
    if (partner) {
      const pc = partner.box.getCenter(new THREE.Vector3()), pp = alongX ? new THREE.Vector2(pc.x, pc.z) : new THREE.Vector2(pc.x, pc.z);
      hingeIdx = [ends[0].distanceTo(pp) > ends[1].distanceTo(pp) ? 0 : 1];
    }
    let best = null;
    for (const hi of hingeIdx) {
      const H = ends[hi], E = ends[1 - hi], dx = E.x - H.x, dz = E.y - H.y;
      for (const sg of [1, -1]) {
        const a = sg * Math.PI / 2, cs = Math.cos(a), sn = Math.sin(a);
        const ex = dx * cs + dz * sn, ez = -dx * sn + dz * cs; // vector de la hoja ya girada
        let score = 0;
        // se recorre todo el arco de apertura (no solo la pose final)
        for (const f of [0.35, 0.7, 1]) {
          const aa = a * f, c2 = Math.cos(aa), s2 = Math.sin(aa), fx = dx * c2 + dz * s2, fz = -dx * s2 + dz * c2;
          for (const t of [0.3, 0.6, 0.9]) for (const y of [b.min.y + 0.4, b.min.y + 1.2, b.max.y - 0.3]) score += 10 * this._hits(H.x + fx * t, y, H.y + fz * t);
        }
        // y se prefiere el lado con más espacio libre
        const eEnd = new THREE.Vector3(H.x + ex, b.min.y + 1.2, H.y + ez), dirv = new THREE.Vector3(ex, 0, ez).normalize();
        this.ray.set(eEnd, dirv); this.ray.near = 0; this.ray.far = 2.5;
        const fh = this.ray.intersectObject(this.collider, false)[0];
        score -= fh ? fh.distance : 2.5;
        if (!best || score < best.score) best = { score, H, dx, dz, a };
      }
    }
    const { H, dx, dz, a } = best;
    const pivot = new THREE.Group(); pivot.position.set(H.x, 0, H.y);
    for (const p of leaf.pieces) {
      const g = p.geo.translate(-H.x, 0, -H.y);
      const mat = p.mesh.material;
      const m = new THREE.Mesh(g, mat); m.castShadow = !mat.transparent; m.receiveShadow = true;
      pivot.add(m);
    }
    this.parent.add(pivot);
    const door = { pivot, H, dx, dz, a, y0: b.min.y, y1: b.max.y, cx: c.x, cz: c.z, t: 0, target: 0 };
    if (leaf.initialOpen) { door.t = door.target = 1; }
    this._apply(door);
    this.list.push(door);
  }

  _apply(d) { const k = d.t * d.t * (3 - 2 * d.t); d.pivot.rotation.y = d.a * k; d.angle = d.a * k; }

  /** Segmento actual de la hoja (para colisiones). */
  segment(d) {
    const cs = Math.cos(d.angle), sn = Math.sin(d.angle);
    return [d.H.x, d.H.y, d.H.x + d.dx * cs + d.dz * sn, d.H.y - d.dx * sn + d.dz * cs];
  }

  /** Puerta más cercana al jugador, preferentemente la que mira. */
  pick(pos, dir, reach = 2.7) {
    let best = null, bs = 1e9;
    for (const d of this.list) {
      if (pos.y < d.y0 - 0.6 || pos.y > d.y1 + 0.6) continue;
      const [x0, z0, x1, z1] = this.segment(d);
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, ox = mx - pos.x, oz = mz - pos.z, dist = Math.hypot(ox, oz);
      if (dist > reach) continue;
      const facing = dist > 1e-3 ? (ox * dir.x + oz * dir.z) / dist / Math.hypot(dir.x, dir.z || 1e-6) : 1;
      const sc = dist - 1.2 * facing;
      if (sc < bs) { bs = sc; best = d; }
    }
    return best;
  }

  toggle(d) { d.target = d.target ? 0 : 1; return d.target; }

  /** Abre/cierra la puerta que se tiene cerca; devuelve true si había alguna. */
  interact(pos, dir) {
    const d = this.pick(pos, dir);
    if (!d) return false;
    this.toggle(d);
    return true;
  }

  update(dt) {
    for (const d of this.list) {
      if (d.t === d.target) continue;
      const step = dt / 0.9;
      d.t = d.target > d.t ? Math.min(d.target, d.t + step) : Math.max(d.target, d.t - step);
      this._apply(d);
    }
  }
}

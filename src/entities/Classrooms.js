import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng } from '../utils/math.js';

/**
 * Aulas del 2.º y 3.º piso, amuebladas como el aula 201 real (fotos): mesas largas de madera con
 * casilleros pegadas a las paredes, sillas de plástico azul con patas cromadas, una mesa central con
 * una maqueta forrada de azul y guirnaldas, pantalla grande sobre pedestal, pizarra con marco de
 * madera, atril y guirnaldas en zigzag en la pared del frente.
 *
 * Los muebles originales (mallas fusionadas del modelo de Blender) se quitan antes de armar el collider.
 * Las mesas se agregan al collider; las sillas no estorban el paso.
 */

const FLOOR_Y = { P2: 8.4, P3: 12.6 };
// sondas dentro de cada aula; `front` = pared donde van la pantalla y la pizarra; `depth` = fondo amueblado
const ROOMS = [
  { id: 'P2 aula oeste', floor: 'P2', front: '+z', depth: 13.6, rect: [-16.58, -7.02, -43.03, -29.2], solid: ['W', 'N', 'S'] },
  { id: 'P2 aula este', floor: 'P2', probe: [4, -37], front: '-x', depth: 21, rect: [-6.48, 14.43, -43.35, -30.72], solid: ['N', 'E'] },
  { id: 'P3 aula oeste', floor: 'P3', front: '+z', depth: 13.3, rect: [-16.2, -6.87, -42.44, -29.1], solid: ['W', 'N', 'S'] },
  { id: 'P3 aula este', floor: 'P3', probe: [4, -37], front: '-x', depth: 21, rect: [-6.3, 14.07, -42.65, -30.54], solid: ['N', 'E'] },
];
// mesas de ajedrez del 4.º piso (en el pasillo, con asientos azules)
const CHESS = [[-3.8, -22.6], [-1.0, -22.6]];
const OLD = /^P[23]_Muebles_Aula_(este|oeste)/;
const KEEP_MAT = /Luz_LED|Plastico_Negro/;

/** Quita los muebles viejos de las aulas (antes de construir el collider). */
export function removeOldClassrooms(model) {
  const rm = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    if (OLD.test(o.name) && !KEEP_MAT.test(o.material?.name ?? '')) rm.push(o);
    if (/^P2_Letrero_AULA_30[12]_Txt/.test(o.name)) rm.push(o); // se re-rotulan como 201 y 202
  });
  rm.forEach((o) => o.parent.remove(o));
  return rm.length;
}

const std = (c, r = 0.7, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const M = {
  wood: std(0xa9622b, 0.55), cubby: std(0x1c1c20, 0.8), steel: std(0x16171a, 0.5, 0.6), chrome: std(0xcfd4da, 0.22, 0.95),
  blue: std(0x1f4fc4, 0.45), cardboard: std(0x1b3fae, 0.85), board: std(0xf4f5f4, 0.35), frame: std(0x9b5a24, 0.6),
  screen: std(0x08090b, 0.15, 0.3), card: std(0xf3f3f0, 0.7), tinselG: std(0x2da44e, 0.4, 0.4), tinselM: std(0xc2186b, 0.4, 0.4),
  wall: std(0xeadfc6, 0.92), tinselY: std(0xe3b422, 0.4, 0.4), fir: std(0x1c6b35, 0.9),
};
const B = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const Cy = (r, h, x, y, z, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(r, r, h, 8, 1); g.rotateX(rx); g.rotateZ(rz); return g.translate(x, y, z); };

function chairGeometries() {
  const blue = mergeGeometries([B(0.42, 0.045, 0.4, 0, 0.45, 0), B(0.4, 0.2, 0.03, 0, 0.74, -0.19)]);
  const legs = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push(Cy(0.011, 0.45, sx * 0.18, 0.225, sz * 0.17));
  for (const sx of [-1, 1]) legs.push(Cy(0.011, 0.32, sx * 0.18, 0.61, -0.19));
  legs.push(B(0.36, 0.014, 0.014, 0, 0.2, 0.17), B(0.36, 0.014, 0.014, 0, 0.2, -0.17), B(0.014, 0.014, 0.34, -0.18, 0.2, 0), B(0.014, 0.014, 0.34, 0.18, 0.2, 0));
  return { blue, chrome: mergeGeometries(legs) };
}

export class Classrooms {
  /** @param {THREE.Mesh} collider malla (con BVH) de muros ya sin los muebles viejos */
  constructor(model, collider, doors = []) {
    this.doors = doors;
    this.group = new THREE.Group(); this.group.name = 'Classrooms';
    this.collider = collider;
    this.rc = new THREE.Raycaster();
    this.chairGeo = chairGeometries();
    this.rooms = ROOMS.map((r, i) => this._room(r, new Rng(40 + i)));
    this._relabel(model);
    for (const [x, z] of CHESS) this._chess(x, 16.8, z);
    model.add(this.group);
  }

  cast(o, d, far) {
    this.rc.set(o, d); this.rc.near = 0; this.rc.far = far;
    return this.rc.intersectObject(this.collider, false)[0] ?? null;
  }

  _room(r, rng) {
    const fy = FLOOR_Y[r.floor], [x0, x1, z0, z1] = r.rect;
    const FR = { '+z': { f: [0, -1], l: [1, 0], c: [x0, z1], W: x1 - x0, D: z1 - z0 }, '-z': { f: [0, 1], l: [1, 0], c: [x0, z0], W: x1 - x0, D: z1 - z0 }, '-x': { f: [1, 0], l: [0, 1], c: [x0, z0], W: z1 - z0, D: x1 - x0 } }[r.front];
    const { f, l, c, W } = FR; const D = Math.min(FR.D, r.depth);
    const wp = (u, v) => new THREE.Vector3(c[0] + l[0] * u + f[0] * v, fy, c[1] + l[1] * u + f[1] * v);
    const yaw = (fx, fz) => Math.atan2(fx, fz);
    const g = new THREE.Group(); g.name = r.id; this.group.add(g);
    // el modelo trae ventanales en los muros exteriores; en las aulas reales son pared llena
    const H = 3.85, t = 0.03, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const wallDefs = { W: [t, x0 + t / 2, cz, t, z1 - z0], E: [t, x1 - t / 2, cz, t, z1 - z0], N: [x1 - x0, cx, z0 + t / 2, x1 - x0, t], S: [x1 - x0, cx, z1 + 0.06, x1 - x0, 0.12] };
    const box = (sx, sy, sz, px, py, pz, collide) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), M.wall); m.position.set(px, py, pz);
      m.receiveShadow = true; m.castShadow = collide; if (!collide) m.userData.noCollide = true; g.add(m);
    };
    for (const k of r.solid ?? []) {
      if (k === 'S') {
        // muro frontal con un vano de entrada (1.5 m) junto al muro este, que da al vestíbulo
        const gx1 = x1 - 0.15, gx0 = gx1 - 1.5, zc = z1 + 0.06, dh = 2.3;
        box(gx0 - x0, H, 0.12, (x0 + gx0) / 2, fy + H / 2, zc, true);
        box(x1 - gx1, H, 0.12, (gx1 + x1) / 2, fy + H / 2, zc, true);
        box(gx1 - gx0, H - dh, 0.12, (gx0 + gx1) / 2, fy + dh + (H - dh) / 2, zc, false);
        this.entries = (this.entries ?? []).concat([[(gx0 + gx1) / 2, z1, fy]]);
        continue;
      }
      const [, px, pz, sx, sz] = wallDefs[k];
      box(sx, H, sz, px, fy + H / 2, pz, false);
    }
    // aberturas: puertas del piso, en coordenadas locales (u lateral, v hacia el fondo)
    const openings = this.doors.filter((d) => Math.abs(d.y0 - fy) < 1).map((d) => {
      const dx = d.cx - c[0], dz = d.cz - c[1];
      return [dx * l[0] + dz * l[1], dx * f[0] + dz * f[1]];
    });
    const nearOpening = (u, v, rad) => openings.some(([ou, ov]) => Math.hypot(u - ou, v - ov) < rad);

    const tops = [], cubs = [], legsG = [], cards = [];
    const chairs = []; // {pos, yaw}
    const tableBox = (u0, u1, v0, v1, th) => {
      // mesa con tapa de madera, casillero oscuro bajo la tapa y patas de acero en los extremos
      const wu = u1 - u0, dv = v1 - v0, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
      const along = wu > dv; // eje largo
      const place = (geo) => geo;
      const P = (uu, vv) => wp(uu, vv);
      const mk = (w, h, d, du, y, dvv) => { // caja de tamaño (u: w, v: d) alineada a los ejes locales
        const p = P(cu + du, cv + dvv); const geo = new THREE.BoxGeometry(Math.abs(l[0] * w + f[0] * d), h, Math.abs(l[1] * w + f[1] * d));
        return geo.translate(p.x, fy + y, p.z);
      };
      tops.push(mk(wu, 0.04, dv, 0, 0.74, 0));
      cubs.push(mk(along ? wu - 0.1 : wu * 0.5, 0.2, along ? dv * 0.5 : dv - 0.1, 0, 0.6, 0));
      const nLeg = Math.max(2, Math.round((along ? wu : dv) / 2.4) + 1);
      for (let i = 0; i < nLeg; i++) {
        const t = nLeg === 1 ? 0.5 : i / (nLeg - 1), pu = along ? u0 + 0.12 + (wu - 0.24) * t : cu, pv = along ? cv : v0 + 0.12 + (dv - 0.24) * t;
        const p = P(pu, pv);
        for (const sg of [-1, 1]) { // dos postes por extremo (marco de acero)
          const q = along ? P(pu, pv + sg * (dv / 2 - 0.06)) : P(pu + sg * (wu / 2 - 0.06), pv);
          legsG.push(new THREE.BoxGeometry(0.045, 0.72, 0.045).translate(q.x, fy + 0.36, q.z));
        }
        const bar = P(pu, pv), bw = along ? 0.03 : wu - 0.12, bd = along ? dv - 0.12 : 0.03;
        legsG.push(new THREE.BoxGeometry(Math.abs(l[0] * bw + f[0] * bd), 0.03, Math.abs(l[1] * bw + f[1] * bd)).translate(bar.x, fy + 0.5, bar.z));
      }
      // tarjetas blancas (como en las fotos)
      const L = along ? wu : dv;
      for (let t = 0.8; t < L - 0.4; t += 1.15) {
        const pu = along ? u0 + t : cu, pv = along ? cv : v0 + t; const p = P(pu, pv);
        cards.push(new THREE.BoxGeometry(0.15, 0.008, 0.1).translate(p.x, fy + 0.765, p.z));
      }
    };

    const vmin = 2.5, vmax = D - 0.3;
    // mesas contra las paredes laterales (se cortan frente a las puertas)
    for (const side of [0, 1]) {
      const edge = side ? W : 0, sgn = side ? -1 : 1;
      let v = vmin;
      while (v < vmax) {
        let e = v;
        while (e + 0.6 <= vmax && !nearOpening(edge, e + 0.3, 1.5) && e - v < 2.4) e += 0.6;
        if (e - v >= 1.2) {
          const u0 = side ? W - 0.78 : 0.03, u1 = side ? W - 0.03 : 0.78;
          tableBox(u0, u1, v, e, 0.75);
          for (let t = v + 0.35; t < e - 0.2; t += 0.62) chairs.push([edge + sgn * 1.12, t, sgn > 0 ? -1 : 1]);
        }
        v = e + (e === v ? 0.6 : 0.05);
      }
    }
    // mesa del fondo, solo si esa pared no tiene puerta
    if (!openings.some(([ou, ov]) => ov > D - 1.5 && ou > 0 && ou < W)) {
      const u0 = 1.55, u1 = W - 1.55;
      tableBox(u0, u1, D - 0.78, D - 0.03, 0.75);
      for (let t = u0 + 0.4; t < u1 - 0.2; t += 0.62) chairs.push([t, D - 1.12, 'back']);
    }
    // mesas centrales largas
    const nC = W > 14 ? 3 : 1;
    for (let i = 0; i < nC; i++) {
      const uc = W * (i + 1) / (nC + 1), v0 = 3.4, v1 = Math.min(D - 2.2, v0 + 9.2);
      tableBox(uc - 0.55, uc + 0.55, v0, v1, 1.1);
      for (let t = v0 + 0.4; t < v1 - 0.2; t += 0.62) { chairs.push([uc - 0.88, t, -1]); chairs.push([uc + 0.88, t, 1]); }
      if (i === Math.floor(nC / 2)) this._maqueta(g, wp, yaw, f, l, uc, (v0 + v1) / 2, fy);
    }

    // sillas (instanciadas)
    const cm = [new THREE.InstancedMesh(this.chairGeo.blue, M.blue, chairs.length), new THREE.InstancedMesh(this.chairGeo.chrome, M.chrome, chairs.length)];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1);
    chairs.forEach(([u, v, face], i) => {
      let fu = 0, fv = 0; // dirección hacia la que mira (en ejes locales)
      if (face === 'back') fv = 1; else fu = face;
      const jitter = rng.range(-0.1, 0.1), pull = rng.range(0, 0.1);
      const pu = u - fu * pull * 0 + (fv ? 0 : -fu * pull), pv = v + (fv ? -pull : 0);
      const p = wp(pu, pv);
      // mirar hacia la mesa: la silla modelada mira a +z local; fu/fv están en ejes (l, f)
      const dir = new THREE.Vector3(l[0] * fu + f[0] * fv, 0, l[1] * fu + f[1] * fv);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw(dir.x, dir.z) + jitter);
      m4.compose(p, q, s1); cm.forEach((m) => m.setMatrixAt(i, m4));
    });
    cm.forEach((m) => { m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; m.userData.noCollide = true; g.add(m); });

    const addMerged = (geos, mat, collide) => {
      const mesh = new THREE.Mesh(mergeGeometries(geos), mat); mesh.receiveShadow = true; mesh.castShadow = false;
      if (!collide) mesh.userData.noCollide = true; g.add(mesh);
    };
    addMerged(tops, M.wood, true); addMerged(cubs, M.cubby, false); addMerged(legsG, M.steel, false); addMerged(cards, M.card, false);

    this._frente(g, wp, f, l, W, fy, yaw);
    return { id: r.id, openings, chairs: chairs.length };
  }

  /** Maqueta azul forrada con guirnaldas sobre la mesa central. */
  _maqueta(g, wp, yaw, f, l, u, v, fy) {
    const p = wp(u, v), blocks = new THREE.Group(); blocks.position.set(p.x, fy + 0.76, p.z);
    blocks.rotation.y = yaw(f[0], f[1]);
    const parts = [[0.9, 0.55, 0.9, -0.2, 0.275, -1.0], [1.5, 0.5, 0.8, 0.1, 0.25, 0.0], [0.8, 0.7, 0.7, 0.3, 0.35, 1.0]];
    for (const [w, h, d, x, y, z] of parts) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.cardboard); m.position.set(x, y, z); blocks.add(m); }
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.42, 20), M.cardboard); cyl.position.set(-0.3, 0.76, -0.1); blocks.add(cyl);
    const tin = [M.tinselG, M.tinselM, M.tinselY];
    for (let i = 0; i < 6; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.3 + (i % 3) * 0.12, 0.02, 6, 24), tin[i % 3]);
      t.rotation.x = Math.PI / 2; t.position.set(-0.3 + (i % 2) * 0.55, 0.3 + i * 0.1, -0.1 + (i % 3 - 1) * 0.5); blocks.add(t);
    }
    blocks.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.userData.noCollide = true; } });
    g.add(blocks);
  }

  /** Pared del frente: pantalla sobre pedestal, pizarra con marco, atril y guirnaldas en zigzag. */
  _frente(g, wp, f, l, W, fy, yaw) {
    const fg = new THREE.Group(); const p0 = wp(W / 2, 0.05);
    fg.position.set(p0.x, fy, p0.z); fg.rotation.y = yaw(f[0], f[1]);   // +z local = hacia el interior del aula
    const box = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.userData.noCollide = true; fg.add(m); return m; };
    const lat = (l[0] || l[1]) ? 1 : 1; // fg.x apunta al eje lateral (l) tras la rotación; el signo se corrige abajo
    const sx = this._latSign(f, l);
    // pantalla y pedestal
    const tx = 0.4 * sx;
    box(1.95, 1.15, 0.07, tx, 1.5, 0.12, M.steel);
    box(1.85, 1.05, 0.01, tx, 1.5, 0.16, M.screen);
    box(0.5, 0.07, 0.07, tx, 2.13, 0.12, M.steel);
    box(0.05, 1.0, 0.05, tx - 0.5, 0.65, 0.14, M.steel); box(0.05, 1.0, 0.05, tx + 0.5, 0.65, 0.14, M.steel);
    box(1.2, 0.04, 0.55, tx, 0.1, 0.25, M.steel); box(0.9, 0.025, 0.3, tx, 0.7, 0.2, M.steel); box(0.25, 0.2, 0.25, tx, 0.24, 0.25, M.cubby);
    // pizarra con marco de madera a un costado de la pantalla
    const bx = (0.4 - 2.9) * sx;
    box(3.0, 1.2, 0.04, bx, 1.55, 0.03, M.frame); box(2.88, 1.08, 0.02, bx, 1.55, 0.055, M.board);
    // atril al otro lado
    const lx = (0.4 + 2.3) * sx;
    box(0.55, 1.05, 0.5, lx, 0.525, 0.45, M.wood);
    const logo = new THREE.Mesh(new THREE.CircleGeometry(0.15, 20), std(0xe0b030, 0.5)); logo.position.set(lx, 0.78, 0.705); logo.userData.noCollide = true; fg.add(logo);
    // guirnaldas verdes en zigzag sobre la pizarra y la pantalla
    for (let k = 0; k < 2; k++) {
      const pts = []; const n = 4, span = 7.2;
      for (let i = 0; i <= n * 8; i++) {
        const t = i / (n * 8), x = (t - 0.5) * span * sx, ph = (t * n + k * 0.5) % 1;
        pts.push(new THREE.Vector3(x, 2.95 - Math.sin(Math.PI * ph) * 0.38, 0.045));
      }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, 0.028, 5, false), M.fir); tube.userData.noCollide = true; fg.add(tube);
    }
    fg.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
    g.add(fg);
  }

  /** signo con el que el eje X local del grupo del frente coincide con el eje lateral l (el grupo gira con yaw(f)). */
  _latSign(f, l) {
    // tras rotar y = atan2(fx,fz), el eje +x local queda en (cosθ, -sinθ) = (fz, -fx)
    const rx = f[1], rz = -f[0];
    return rx * l[0] + rz * l[1] >= 0 ? 1 : -1;
  }

  /** Letreros de las aulas del 2.º piso: 302 -> 201 (aula este) y 301 -> 202 (aula oeste). */
  _relabel(model) {
    const targets = { P2_Letrero_AULA_302: ['AULA 201', 'AULA 301'], P2_Letrero_AULA_301: ['AULA 202', 'AULA 302'] };
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh || !targets[o.name]) return;
      const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
      const alongX = s.x > s.z; // el cartel es más ancho que grueso; su normal es el eje corto
      const n = alongX ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      const fp = this.cast(c.clone().addScaledVector(n, 0.05), n, 6)?.distance ?? 6, fn = this.cast(c.clone().addScaledVector(n, -0.05), n.clone().negate(), 6)?.distance ?? 6;
      if (fn > fp) n.negate(); // el frente da hacia el lado más despejado (el pasillo)
      const w = alongX ? s.x : s.z, h = s.y, th = (alongX ? s.z : s.x) / 2;
      const mk = (text, pos) => {
        const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192;
        const x = cv.getContext('2d');
        x.fillStyle = '#10151c'; x.fillRect(0, 0, 512, 192); x.strokeStyle = '#c9a24a'; x.lineWidth = 8; x.strokeRect(8, 8, 496, 176);
        x.fillStyle = '#ffffff'; x.font = '700 92px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 100);
        const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.98, h * 0.98), new THREE.MeshBasicMaterial({ map: tex }));
        pl.position.copy(pos); pl.lookAt(pos.clone().add(n));
        pl.userData.noCollide = true; this.group.add(pl);
      };
      mk(targets[o.name][0], c.clone().addScaledVector(n, th + 0.006));
      // 3.er piso: mismo lugar un nivel más arriba, pegado a la pared que haya allí
      const c3 = c.clone(); c3.y += 4.2;
      const hit = this.cast(c3.clone().addScaledVector(n, 0.6), n.clone().negate(), 1.5);
      mk(targets[o.name][1], hit ? hit.point.clone().addScaledVector(n, 0.008) : c3.addScaledVector(n, th + 0.006));
      o.visible = false; // el cartel viejo (con "301/302") queda oculto; el nuevo lo cubre
    });
  }

  /** Mesa de ajedrez con tablero, piezas y dos sillas azules enfrentadas. */
  _chess(x, y, z) {
    const g = new THREE.Group(); g.position.set(x, y, z); this.group.add(g);
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const k = cv.getContext('2d');
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { k.fillStyle = (i + j) % 2 ? '#3a2412' : '#ecd9b0'; k.fillRect(i * 56 + 32, j * 56 + 32, 56, 56); }
    k.fillStyle = '#6b3f1d'; k.fillRect(0, 0, 512, 32); k.fillRect(0, 480, 512, 32); k.fillRect(0, 0, 32, 512); k.fillRect(480, 0, 32, 512);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.04, 0.85), [M.wood, M.wood, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }), M.wood, M.wood, M.wood]);
    top.position.y = 0.74; top.receiveShadow = true; g.add(top);
    const base = new THREE.Mesh(mergeGeometries([Cy(0.05, 0.72, 0, 0.36, 0), Cy(0.3, 0.03, 0, 0.015, 0)]), M.steel); g.add(base);
    // piezas: fila trasera (torre, caballo, alfil, dama, rey…) y peones, en mármol claro y oscuro
    const light = std(0xf1e6cf, 0.35), dark = std(0x24160c, 0.35);
    const heights = [0.075, 0.07, 0.085, 0.095, 0.11, 0.085, 0.07, 0.075];
    for (const [mat, row, prow] of [[light, 3.5, 2.5], [dark, -3.5, -2.5]]) {
      const gs = [], gp = [];
      for (let i = 0; i < 8; i++) {
        const px = (i - 3.5) * 0.0875 * 0.93 * 1, h = heights[i];
        gs.push(Cy(0.022, h, px, 0.76 + h / 2, row * 0.0875 * 0.93), new THREE.SphereGeometry(0.02, 8, 6).translate(px, 0.76 + h + 0.01, row * 0.0875 * 0.93));
        gp.push(Cy(0.017, 0.045, px, 0.76 + 0.0225, prow * 0.0875 * 0.93), new THREE.SphereGeometry(0.016, 8, 6).translate(px, 0.76 + 0.055, prow * 0.0875 * 0.93));
      }
      const m = new THREE.Mesh(mergeGeometries([...gs, ...gp]), mat); m.castShadow = false; m.userData.noCollide = true; g.add(m);
    }
    const geos = this.chairGeo;
    for (const sg of [-1, 1]) for (const [geo, mat] of [[geos.blue, M.blue], [geos.chrome, M.chrome]]) {
      const c = new THREE.Mesh(geo, mat); c.position.set(0, 0, sg * 0.72); c.rotation.y = sg > 0 ? Math.PI : 0; c.userData.noCollide = true; g.add(c);
    }
    g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  }
}

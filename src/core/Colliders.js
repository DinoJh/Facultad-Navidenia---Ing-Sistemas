import * as THREE from 'three';

/** Registro de obstáculos: malla BVH del edificio + cilindros (árboles, fogata, autos, postes). */
export class Colliders {
  constructor() {
    this.circles = [];
    this.mesh = null;
    this.ray = new THREE.Raycaster();
    this.ray.firstHitOnly = true;
    this._dirs = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(Math.cos(i * Math.PI / 4), 0, Math.sin(i * Math.PI / 4)));
  }

  setMesh(mesh) { this.mesh = mesh; }
  setHeightFn(fn) { this.heightFn = fn; }
  addCircles(list) { if (list) this.circles.push(...list); }

  /** Lanza un rayo contra el edificio; devuelve { point, normal, distance } o null. */
  cast(origin, dir, far = 50) {
    if (!this.mesh) return null;
    this.ray.set(origin, dir.clone().normalize()); this.ray.near = 0; this.ray.far = far;
    const h = this.ray.intersectObject(this.mesh, false)[0];
    if (!h) return null;
    const n = h.face.normal.clone();
    if (n.dot(this.ray.ray.direction) > 0) n.negate(); // normal hacia el origen del rayo
    return { point: h.point.clone(), normal: n, distance: h.distance };
  }

  /** Altura del suelo bajo (x,z) buscando desde `fromY` hacia abajo; 0 si no hay geometría. */
  groundAt(x, fromY, z) {
    let best = this.heightFn ? this.heightFn(x, z) : 0;
    if (this.lift) best = Math.max(best, this.lift.groundAt(x, z, fromY));
    if (this.mesh) {
      this.ray.set(new THREE.Vector3(x, fromY, z), new THREE.Vector3(0, -1, 0));
      this.ray.near = 0; this.ray.far = fromY + 2;
      const h = this.ray.intersectObject(this.mesh, false)[0];
      if (h) best = Math.max(best, h.point.y);
    }
    return best;
  }

  /** Empuja la posición fuera de muros y cilindros. Devuelve la nueva posición (muta `pos`). */
  resolve(pos, feetY, radius = 0.38) {
    if (this.mesh) {
      const o = new THREE.Vector3();
      for (const h of [feetY + 0.55, feetY + 1.35]) {
        for (const d of this._dirs) {
          o.set(pos.x, h, pos.z);
          this.ray.set(o, d); this.ray.near = 0; this.ray.far = radius;
          const hit = this.ray.intersectObject(this.mesh, false)[0];
          if (hit) { const push = radius - hit.distance; pos.x -= d.x * push; pos.z -= d.z * push; }
        }
      }
    }
    for (const d of this.doors?.list ?? []) {
      if (feetY > d.y1 || feetY + 1.6 < d.y0) continue;
      const [x0, z0, x1, z1] = this.doors.segment(d);
      const sx = x1 - x0, sz = z1 - z0, l2 = sx * sx + sz * sz || 1;
      const t = Math.max(0, Math.min(1, ((pos.x - x0) * sx + (pos.z - z0) * sz) / l2));
      const px = x0 + sx * t, pz = z0 + sz * t, dx = pos.x - px, dz = pos.z - pz, r = radius * 0.7 + 0.04, d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-8) { const dl = Math.sqrt(d2), k = (r - dl) / dl; pos.x += dx * k; pos.z += dz * k; }
    }
    this.lift?.resolve(pos, feetY, radius);
    for (const c of this.circles) {
      const dx = pos.x - c.x, dz = pos.z - c.z, rr = c.r + radius * 0.8;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), k = (rr - d) / d; pos.x += dx * k; pos.z += dz * k; }
    }
    return pos;
  }
}

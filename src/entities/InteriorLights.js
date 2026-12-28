import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { damp } from '../utils/math.js';

/**
 * "Pool" de luces interiores. El edificio tiene ~60 luces puntuales (una por ambiente);
 * encender todas saturaría el shader. Solo se activan las N más cercanas a la cámara
 * y su intensidad se interpola, así no hay saltos (ni recompilación de shaders).
 */
export class InteriorLights extends Entity {
  constructor(defs, { size = 8, scale = 0.55, distance = 15 } = {}) {
    super('InteriorLights');
    this.defs = defs.map((d) => ({ ...d, v: new THREE.Vector3(...d.pos), color: new THREE.Color(...d.color) }));
    this.scale = scale;
    this.lights = Array.from({ length: size }, () => {
      const l = new THREE.PointLight(0xfff0d8, 0, distance, 2);
      l.castShadow = false;
      this.group.add(l);
      return { light: l, target: 0, def: null };
    });
    this._acc = 1;
    this.enabled = true;
    this.level = 1;
  }

  update(dt, time, engine) {
    this._acc += dt;
    if (this._acc > 0.2) {
      this._acc = 0;
      const cam = engine.camera.position;
      const sorted = this.defs
        .map((d) => ({ d, dist: d.v.distanceToSquared(cam) }))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, this.lights.length);
      // reutiliza luces que ya estaban asignadas para no mover luz a otro cuarto en pleno fade
      const free = this.lights.filter((s) => !sorted.some((x) => x.d === s.def));
      for (const { d } of sorted) {
        if (this.lights.some((s) => s.def === d)) continue;
        const slot = free.shift();
        slot.def = d; slot.light.position.copy(d.v); slot.light.color.copy(d.color);
        slot.light.intensity = 0; // entra con fundido
      }
      for (const s of this.lights) {
        const keep = sorted.some((x) => x.d === s.def);
        s.target = keep && this.enabled ? Math.min(s.def.energia, 90) * this.scale * this.level : 0;
      }
    }
    for (const s of this.lights) s.light.intensity = damp(s.light.intensity, s.target, 5, dt);
  }
}

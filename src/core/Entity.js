import * as THREE from 'three';

/**
 * Clase base de todo objeto del mundo. Cada entidad posee un `group`
 * (su raíz en la escena) y puede implementar `update(dt, time, ctx)`.
 */
export class Entity {
  constructor(name = 'Entity') {
    this.name = name;
    this.group = new THREE.Group();
    this.group.name = name;
  }

  /** Llamado cada frame por el Engine. */
  update(/* dt, time, ctx */) {}

  /** Libera geometrías, materiales y texturas propias. */
  dispose() {
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    });
    this.group.removeFromParent();
  }
}

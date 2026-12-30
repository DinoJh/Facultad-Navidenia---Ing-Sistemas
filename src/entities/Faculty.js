import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { Entity } from '../core/Entity.js';
import { extractDoors, Doors } from './Doors.js';
import { prepareElevator, Elevator } from './Elevator.js';
import { Classrooms, removeOldClassrooms } from './Classrooms.js';
import { TextureFactory } from '../core/TextureFactory.js';

THREE.Mesh.prototype.raycast = acceleratedRaycast;

const GLASS = /vidrio|ventana|cristal|glass|baranda_v|cortina/i;
const FLOOR = /piso|porcelan|granito|plaza|alfombra|losa/i;
const METAL = /acero|metal|cromo|inox/i;

/** Pisos que se reemplazan por losas procedurales: [tamaño de la textura en metros, rugosidad, textura]. */
const FLOORS = {
  Mat_Piso_Porcelanato_Lobby: { size: 2.4, rough: 0.22, tex: () => TextureFactory.slab({ n: 2, key: 'slab_lobby', seed: 3 }) },
  Mat_Piso_Bano: { size: 1.2, rough: 0.28, tex: () => TextureFactory.slab({ n: 4, base: [200, 208, 212], vein: 0.15, grout: [150, 156, 160], key: 'slab_bano', seed: 8 }) },
  Mat_Piso_Garaje_Sotano: { size: 6, rough: 0.6, tex: () => TextureFactory.slab({ n: 2, base: [128, 129, 132], vein: 0.05, grout: [92, 92, 96], key: 'slab_garaje', seed: 12 }) },
  Mat_Azotea_Losa: { size: 3, rough: 0.7, tex: () => TextureFactory.slab({ n: 3, base: [112, 124, 140], vein: 0.05, grout: [66, 72, 82], key: 'slab_azotea', seed: 5 }) },
};

/** Cielo raso: cuadrículas color manteca de 60 cm (placas de cielo falso). */
const CEILING = { size: 2.4, rough: 0.85, tex: () => TextureFactory.slab({ n: 4, base: [244, 226, 172], vein: 0, grout: [182, 160, 104], key: 'ceiling_manteca', seed: 21 }) };
const CEILING_MESH = /^Losa_(P2|P3|P4|AZ)_2$/;

/** Convierte un material estándar en losa: la textura se proyecta con coordenadas de mundo (XZ). */
function makeSlabMaterial(m, { size, rough, tex }) {
  const slab = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough, metalness: 0.0, envMapIntensity: 1.1 });
  slab.name = m.name;
  const map = tex();
  slab.onBeforeCompile = (sh) => {
    sh.uniforms.uSlab = { value: map }; sh.uniforms.uSlabSize = { value: size };
    sh.vertexShader = 'varying vec3 vSlabPos;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vSlabPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vSlabPos; uniform sampler2D uSlab; uniform float uSlabSize;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', 'vec4 slabTex = texture2D(uSlab, vSlabPos.xz / uSlabSize); diffuseColor.rgb *= slabTex.rgb;')
      .replace('#include <roughnessmap_fragment>',
        'float roughnessFactor = roughness * mix(2.8, 1.0, smoothstep(0.30, 0.5, dot(slabTex.rgb, vec3(0.333))));');
  };
  return slab;
}

/**
 * Edificio de la EPIS, importado desde Blender (.glb). Se mejora en Three.js:
 *  - materiales PBR (vidrio con reflejos, pisos brillantes, metales),
 *  - sombras, emisivos con "bloom" en luminarias,
 *  - geometría de colisión acelerada con BVH para el recorrido en primera persona.
 */
export class Faculty extends Entity {
  constructor() {
    super('Faculty');
    this.collider = null;
    this.glassMaterials = [];
    this.emissives = [];
  }

  update(dt, time, engine) { this.doors?.update(dt); this.elevator?.update(dt, time, engine); }

  /** 1 = noche (luminarias a pleno) · 0 = día (luces de oficina tenues). */
  setLevel(k) {
    for (const e of this.emissives) e.m.emissiveIntensity = e.base * (0.35 + 0.65 * k);
  }

  setModel(gltf) {
    this.model = gltf.scene;
    this.group.add(this.model);
    const seen = new Set();

    const ceilingMat = makeSlabMaterial({ name: 'Mat_Cielo_Raso' }, CEILING);
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      if (CEILING_MESH.test(o.name)) { o.material = ceilingMat; return; }
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const out = mats.map((m) => this._upgrade(m, seen));
      o.material = Array.isArray(o.material) ? out : out[0];
      if (o.material.transparent) o.castShadow = false;
    });
    const doorData = extractDoors(this.model);
    const liftData = prepareElevator(this.model);
    removeOldClassrooms(this.model);
    this._buildCollider();
    this.doors = new Doors(doorData, this.group, this.collider);
    this.classrooms = new Classrooms(this.model, this.collider, this.doors.list); // ubica mesas evitando puertas
    this.group.remove(this.collider); this.collider.geometry.dispose();
    this._buildCollider();                                                         // collider final: muros + mesas
    this.doors.collider = this.collider;
    if (liftData) { this.elevator = new Elevator(liftData); this.group.add(this.elevator.group); }
    return this;
  }

  _upgrade(m, seen) {
    if (seen.has(m)) return m._epis ?? m;
    seen.add(m);
    const name = m.name || '';
    if (name === 'Mat_Pared_Interior_Blanco' && m.color) m.color.multiply(new THREE.Color(1.0, 0.97, 0.92)); // muros ligeramente cálidos
    if (FLOORS[name]) { const sm = makeSlabMaterial(m, FLOORS[name]); m._epis = sm; return sm; }
    if (GLASS.test(name)) {
      const g = new THREE.MeshPhysicalMaterial({
        color: m.color?.clone() ?? new THREE.Color(0x9cc4ff),
        metalness: 0.0, roughness: 0.28, specularIntensity: 0.6, transparent: true,
        opacity: Math.min(m.opacity ?? 1, 0.32), envMapIntensity: 2.4,
        clearcoat: 0.0, side: THREE.DoubleSide, depthWrite: false,
      });
      g.name = name; m._epis = g; this.glassMaterials.push(g);
      return g;
    }
    if (m.isMeshStandardMaterial) {
      m.envMapIntensity = METAL.test(name) ? 1.6 : 0.7;
      if (FLOOR.test(name)) { m.roughness = Math.max(0.55, Math.min(m.roughness, 0.7)); m.envMapIntensity = 0.6; }
      // las luminarias de Blender traen emisión 6-10: en HDR + bloom queman la imagen
      if (m.emissiveIntensity > 1) m.emissiveIntensity = Math.min(m.emissiveIntensity * 0.12, 1.2);
      if (m.emissiveIntensity > 0 && m.emissive.getHex() > 0) this.emissives.push({ m, base: m.emissiveIntensity });
    }
    return m;
  }

  /** Fusiona toda la geometría sólida en una malla con BVH (solo posiciones). */
  _buildCollider() {
    this.model.updateMatrixWorld(true);
    const parts = [];
    this.model.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.userData.noCollide || !o.geometry.attributes.position) return;
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
      g.applyMatrix4(o.matrixWorld);
      parts.push(g);
    });
    const merged = mergeGeometries(parts, false);
    parts.forEach((g) => g.dispose());
    merged.boundsTree = new MeshBVH(merged);
    this.collider = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    this.collider.visible = false;
    this.group.add(this.collider);
  }
}

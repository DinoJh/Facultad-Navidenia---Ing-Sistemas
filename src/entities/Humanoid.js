import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Entity } from '../core/Entity.js';
import { Rng } from '../utils/math.js';

const col = (c) => new THREE.Color(c);

/**
 * Persona con esqueleto (modelos de ejemplo de Three.js: Xbot y Michelle, de Mixamo).
 * - 'xbot': se "viste" con un shader que pinta por zonas (abrigo, pantalón, botas, guantes, piel)
 *   y se le añaden gorro, bufanda, barba y lentes sobre los huesos de la cabeza y el cuello.
 * - 'michelle': modelo texturizado que baila samba.
 * Puede estar de pie (animación) o sentada (pose fija calculada con rotaciones en el mundo).
 */
export class Humanoid extends Entity {
  constructor(assets, o = {}) {
    super('Humanoid');
    this.kind = o.kind ?? 'xbot';
    const src = assets[this.kind];
    const rng = new Rng(o.seed ?? 1);
    this.model = clone(src.scene);
    this.group.add(this.model);
    this.mixer = null;

    this.model.traverse((m) => {
      if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; }
      if (m.name === 'Beta_Joints') m.visible = false; // capa de articulaciones: 20 mil triángulos que casi no se notan
    });
    if (this.kind === 'xbot') this._dress(o);
    this.model.updateMatrixWorld(true);
    this._accessories(o, rng);

    if (o.pose === 'sit') this._sit();
    else {
      this.mixer = new THREE.AnimationMixer(this.model);
      const want = o.anim ?? (this.kind === 'michelle' ? 'SambaDance' : 'idle');
      const clip = src.animations.find((a) => a.name === want) ?? src.animations[0];
      const act = this.mixer.clipAction(clip);
      act.time = rng.range(0, clip.duration); act.timeScale = rng.range(0.9, 1.1); act.play();
    }
    this.group.scale.setScalar(o.scale ?? 1);
    if (o.name) this._label(o.name);
    this.rotY = 0;
  }

  /** Pinta el maniquí por zonas usando la posición en pose de referencia. */
  _dress(o) {
    const u = {
      uJacket: { value: col(o.shirt ?? 0x2a4f9a) }, uPants: { value: col(o.pants ?? 0x23283a) },
      uBoot: { value: col(0x1a1b1f) }, uGlove: { value: col(o.glove ?? 0x202226) }, uSkin: { value: col(o.skin ?? 0xd9a47a) },
    };
    this.model.traverse((m) => {
      if (!m.isMesh) return;
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0.0 });
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = 'varying vec3 vBind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBind = position;');
        sh.fragmentShader = 'varying vec3 vBind; uniform vec3 uJacket, uPants, uBoot, uGlove, uSkin;\n' + sh.fragmentShader.replace('#include <color_fragment>', `
          float h = vBind.y; float ax = abs(vBind.x);
          vec3 c = uPants;
          c = mix(c, uJacket, smoothstep(0.80, 0.86, h));
          c = mix(c, uBoot, 1.0 - smoothstep(0.10, 0.13, h));
          float arm = smoothstep(0.70, 0.74, ax) * step(1.2, h);
          c = mix(c, uGlove, arm);
          c = mix(c, uSkin, smoothstep(1.52, 1.55, h));
          // costura / dobladillo del abrigo
          c *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.025, abs(h - 0.83)));
          diffuseColor.rgb = c;`);
      };
      mat.customProgramCacheKey = () => 'xbot-dress';
      m.material = mat;
    });
    this.uniforms = u;
  }

  _accessories(o, rng) {
    const head = this.model.getObjectByName('mixamorigHead'), neck = this.model.getObjectByName('mixamorigNeck');
    if (!head) return;
    const wrap = (bone) => {
      const s = new THREE.Vector3(); bone.getWorldScale(s);
      const g = new THREE.Group(); g.scale.setScalar(1 / s.x); bone.add(g); return g;
    };
    const cache = (this.constructor._mats ??= new Map());
    const mat = (c, r = 0.85) => { const k = `${c}|${r}`; if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: r })); return cache.get(k); };
    const add = (g, geo, m, x, y, z, rot) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); if (rot) me.rotation.set(...rot); g.add(me); return me; };
    const H0 = wrap(head), N = wrap(neck);
    const H = new THREE.Group(); H.scale.setScalar(1.22); H.position.set(0, 0.005, 0.03); H0.add(H); // la cabeza del maniquí es más grande que lo supuesto
    // rostro sencillo (el maniquí no trae): ojos, cejas, nariz, boca y orejas
    const skinC = (this.uniforms ? this.uniforms.uSkin.value : col(0xd9a47a));
    const skinM = mat(skinC.getHex(), 0.65);
    const dark = mat(0x16130f, 0.5), eyeW = mat(0xf2efe8, 0.4);
    for (const sx of [-1, 1]) {
      add(H, new THREE.SphereGeometry(0.0155, 10, 8), eyeW, sx * 0.036, 0.118, 0.087).scale.set(1, 0.7, 0.5);
      add(H, new THREE.SphereGeometry(0.0085, 8, 6), dark, sx * 0.036, 0.118, 0.093);
      add(H, new THREE.BoxGeometry(0.036, 0.007, 0.01), mat(o.hair ?? 0x2a1d14, 1), sx * 0.037, 0.145, 0.088, [0, 0, sx * 0.12]);
      add(H, new THREE.SphereGeometry(0.022, 8, 6), skinM, sx * 0.093, 0.1, -0.005).scale.set(0.45, 1, 0.8);
    }
    add(H, new THREE.ConeGeometry(0.014, 0.04, 8), skinM, 0, 0.088, 0.1, [Math.PI / 2 - 0.3, 0, 0]);
    add(H, new THREE.BoxGeometry(0.036, 0.006, 0.008), mat(0x7a3434, 0.6), 0, 0.045, 0.088);
    const hat = 'chullo'; // todos llevan chullo andino
    const red = mat(0xc4161c), white = mat(0xf6f6f6, 1);
    if (hat === 'chullo') {
      const pal = [[0xc4161c, 0xf2c230], [0x1f7a4a, 0xf0e6c8], [0x2a5aa0, 0xe8872a], [0xe8872a, 0x6a2a8a], [0x7a2a8a, 0xf2c230], [0xf2c230, 0xc4161c]];
      const [c1, c2] = pal[Math.floor(rng.next() * pal.length) % pal.length];
      const m1 = mat(c1, 1), m2 = mat(c2, 1), m3 = mat(0xf4f0e6, 1);
      // gorro de lana con orejeras, franja con guarda andina, borla y flecos
      const dome = add(H, new THREE.SphereGeometry(0.122, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), m1, 0, 0.125, -0.005); dome.scale.set(1, 1.08, 1.06);
      add(H, new THREE.TorusGeometry(0.119, 0.014, 6, 24), m2, 0, 0.158, -0.005, [Math.PI / 2, 0, 0]);
      add(H, new THREE.TorusGeometry(0.113, 0.01, 6, 24), m3, 0, 0.19, -0.005, [Math.PI / 2, 0, 0]);
      add(H, new THREE.TorusGeometry(0.1, 0.01, 6, 24), m2, 0, 0.222, -0.005, [Math.PI / 2, 0, 0]);
      add(H, new THREE.SphereGeometry(0.03, 10, 8), m2, 0, 0.277, -0.005);
      for (const sx of [-1, 1]) {
        const fl = add(H, new THREE.CapsuleGeometry(0.032, 0.1, 4, 8), m1, sx * 0.112, 0.045, 0.0); fl.scale.set(0.55, 1, 1);
        add(H, new THREE.CylinderGeometry(0.005, 0.016, 0.07, 6), m2, sx * 0.116, -0.075, 0.0);
        add(H, new THREE.SphereGeometry(0.018, 8, 6), m2, sx * 0.116, -0.115, 0.0);
      }
    } else if (hat === 'santa') {
      add(H, new THREE.ConeGeometry(0.115, 0.3, 16), red, 0, 0.27, -0.045, [-0.3, 0, 0]);
      add(H, new THREE.TorusGeometry(0.112, 0.03, 8, 20), white, 0, 0.145, 0.0, [Math.PI / 2 - 0.1, 0, 0]);
      add(H, new THREE.SphereGeometry(0.036, 10, 8), white, 0, 0.42, -0.16);
    } else if (hat === 'beanie') {
      const c = rng.pick([0x2a5d9f, 0x1f7a4a, 0xd0792a, 0x7a2a8a, 0xb3262d]);
      const b = add(H, new THREE.SphereGeometry(0.125, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(c, 1), 0, 0.15, -0.012); b.scale.set(1, 1.05, 1.08);
      add(H, new THREE.TorusGeometry(0.122, 0.022, 8, 20), mat(c, 1), 0, 0.15, -0.012, [Math.PI / 2, 0, 0]);
      add(H, new THREE.SphereGeometry(0.034, 8, 6), white, 0, 0.29, -0.012);
    } else if (hat === 'antlers') {
      const br = mat(0x6a4a2a, 0.9);
      for (const sx of [-1, 1]) {
        add(H, new THREE.CylinderGeometry(0.008, 0.014, 0.2, 6), br, sx * 0.08, 0.3, 0, [0, 0, -sx * 0.5]);
        add(H, new THREE.CylinderGeometry(0.006, 0.01, 0.1, 6), br, sx * 0.13, 0.35, 0, [0, 0, sx * 0.4]);
      }
    }
    if (o.scarf !== null) {
      const sc = mat(o.scarfColor ?? rng.pick([0xc0282d, 0x1f7a4a, 0xe0b030, 0xeeeeee, 0x2a5aa0]), 0.95);
      add(N, new THREE.TorusGeometry(0.105, 0.05, 10, 20), sc, 0, 0.0, 0.0, [Math.PI / 2, 0, 0]).scale.set(1.05, 1, 1.0);
      add(N, new THREE.BoxGeometry(0.08, 0.34, 0.03), sc, 0.07, -0.14, 0.12, [0, 0, 0.06]);
    }
    if (o.glasses) {
      const fm = mat(0x15171c, 0.4);
      for (const sx of [-1, 1]) add(H, new THREE.TorusGeometry(0.028, 0.004, 6, 18), fm, sx * 0.045, 0.12, 0.098);
      add(H, new THREE.BoxGeometry(0.03, 0.004, 0.004), fm, 0, 0.125, 0.1);
    }
    this._bake(H0); this._bake(N);
  }

  /** Funde las piezas sueltas de un accesorio en una malla por material (menos llamadas de dibujo). */
  _bake(root) {
    root.updateWorldMatrix(true, true);
    const inv = root.matrixWorld.clone().invert();
    const by = new Map(), old = [];
    root.traverse((m) => {
      if (!m.isMesh) return;
      m.updateWorldMatrix(true, false);
      const g = m.geometry.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld));
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
      if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
      (by.get(m.material) ?? by.set(m.material, []).get(m.material)).push(g);
      old.push(m);
    });
    for (const m of old) { m.parent.remove(m); m.geometry.dispose(); }
    for (const [material, geos] of by) {
      const merged = new THREE.Mesh(mergeGeometries(geos, false), material);
      merged.frustumCulled = false; root.add(merged);
      geos.forEach((g) => g.dispose());
    }
  }

  /** Gira un hueso alrededor de un eje del MUNDO. */
  _rot(name, axis, angle) {
    const b = this.model.getObjectByName(name); if (!b) return;
    this.model.updateMatrixWorld(true);
    const pq = new THREE.Quaternion(); b.parent.getWorldQuaternion(pq);
    const delta = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    b.quaternion.premultiply(pq.clone().invert().multiply(delta).multiply(pq));
    this.model.updateMatrixWorld(true);
  }

  _sit() {
    const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
    for (const s of ['Left', 'Right']) {
      this._rot(`mixamorig${s}UpLeg`, X, -Math.PI / 2 + 0.05);
      this._rot(`mixamorig${s}Leg`, X, Math.PI / 2 - 0.1);
      const arm = this.model.getObjectByName(`mixamorig${s}Arm`);
      const p = new THREE.Vector3(); arm.getWorldPosition(p);
      const sign = p.x > 0 ? -1 : 1;                 // el brazo que apunta a +X baja con rotación negativa
      this._rot(`mixamorig${s}Arm`, Z, sign * 1.25);
      this._rot(`mixamorig${s}ForeArm`, X, -1.2);
    }
    this._rot('mixamorigSpine1', X, -0.12);
    this.model.position.y = -0.46;                   // la pelvis queda a la altura del asiento
    this.sitting = true;
  }

  _label(text) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(10,14,22,0.78)'; g.beginPath(); g.roundRect(8, 16, 496, 96, 40); g.fill();
    g.strokeStyle = 'rgba(255,196,110,0.9)'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#fff'; g.font = '700 56px system-ui, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 66);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    this.label.scale.set(1.0, 0.25, 1); this.label.position.set(0, 2.15, 0); this.label.renderOrder = 5;
    this.group.add(this.label);
  }

  update(dt, time, engine) {
    if (!this.mixer) return;
    // animación por niveles de detalle: cerca a cada cuadro, medio a 1/3, lejos congelada
    this._acc = (this._acc ?? 0) + dt;
    if ((this._n = ((this._n ?? Math.floor(Math.random() * 3)) + 1)) % 3 === 0 || !engine) {
      this.group.getWorldPosition(this._p ??= new THREE.Vector3());
      this._d2 = engine ? engine.camera.position.distanceToSquared(this._p) : 0;
    }
    const d2 = this._d2 ?? 0;
    if (d2 > 70 * 70) { this._acc = 0; return; }
    if (d2 > 26 * 26 && this._n % 3) return;
    this.mixer.update(this._acc); this._acc = 0;
  }
}

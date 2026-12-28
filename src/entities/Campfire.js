import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { TextureFactory } from '../core/TextureFactory.js';
import { FireParticles } from '../effects/FireParticles.js';
import { Rng } from '../utils/math.js';

/**
 * Gran fogata navideña: troncos en pirámide, anillo de piedras, llamas/humo/chispas en GPU,
 * luz cálida parpadeante que proyecta sombras sobre la gente y un charco de luz en el suelo.
 */
export class Campfire extends Entity {
  constructor(position, { scale = 1 } = {}) {
    super('Campfire');
    this.group.position.copy(position);
    this.scale = scale;
    this.level = 1; // 1 = encendida (noche) · 0 = apagada (día)
    this.rng = new Rng(808);
    this.colliders = [{ x: position.x, z: position.z, r: 2.6 * scale }];
    this._logs();
    this._stones();
    this._flames();
    this._light();
    this._glow();
  }

  _logs() {
    const bark = new THREE.MeshStandardMaterial({
      map: TextureFactory.bark(), color: 0x3d2f26, roughness: 1,
      emissive: 0xff3a00, emissiveIntensity: 0.0,
    });
    this.logMat = bark;
    const s = this.scale, r = this.rng;
    const logGeo = new THREE.CylinderGeometry(0.2, 0.24, 3.4, 10);
    // pirámide de troncos inclinados
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r.range(-0.1, 0.1);
      const m = new THREE.Mesh(logGeo, bark);
      m.scale.setScalar(s * r.range(0.85, 1.1));
      m.position.set(Math.cos(a) * 0.9 * s, 1.5 * s, Math.sin(a) * 0.9 * s);
      m.lookAt(0, 3.2 * s, 0);
      m.rotateX(Math.PI / 2);
      m.castShadow = true; m.receiveShadow = true;
      this.group.add(m);
    }
    // base: troncos tumbados formando cuadro
    const flat = new THREE.CylinderGeometry(0.22, 0.22, 2.6, 10);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(flat, bark);
      m.scale.setScalar(s);
      const a = (i / 6) * Math.PI;
      m.rotation.z = Math.PI / 2; m.rotation.y = a;
      m.position.y = (0.25 + (i % 2) * 0.4) * s;
      m.castShadow = true;
      this.group.add(m);
    }
    // brasas incandescentes en el suelo
    const ember = new THREE.Mesh(new THREE.CircleGeometry(1.7 * s, 24),
      new THREE.MeshBasicMaterial({ color: 0xff5a14, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    ember.rotation.x = -Math.PI / 2; ember.position.y = 0.06;
    this.embers = ember; this.group.add(ember);
  }

  _stones() {
    const s = this.scale, r = this.rng, n = 22;
    const geo = new THREE.DodecahedronGeometry(0.55, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0x6a6d75, roughness: 0.95, flatShading: true });
    const inst = new THREE.InstancedMesh(geo, mat, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, R = 2.55 * s;
      const k = r.range(0.8, 1.25) * s;
      e.set(r.range(0, 3), r.range(0, 3), r.range(0, 3)); q.setFromEuler(e);
      m.compose(new THREE.Vector3(Math.cos(a) * R, 0.22 * k, Math.sin(a) * R), q, new THREE.Vector3(k * 1.1, k * 0.75, k));
      inst.setMatrixAt(i, m);
    }
    inst.castShadow = true; inst.receiveShadow = true;
    this.group.add(inst);
  }

  _flames() {
    const s = this.scale;
    this.flame = new FireParticles({ count: 520, radius: 1.25 * s, height: 5.6 * s, size: 1.7 * s, speed: 0.95,
      colors: [0xffd27a, 0xff6a10, 0x8a1204], alpha: 0.2, turbulence: 0.8 * s, taper: 0.6, seed: 1 });
    this.core = new FireParticles({ count: 160, radius: 0.5 * s, height: 3.0 * s, size: 1.3 * s, speed: 1.3,
      colors: [0xfff4c0, 0xffb23a, 0xff6a10], alpha: 0.3, turbulence: 0.3 * s, taper: 0.9, seed: 2 });
    this.smoke = new FireParticles({ count: 150, radius: 0.9 * s, height: 16 * s, size: 3.5 * s, speed: 0.12,
      colors: [0x2a2420, 0x3d3a3c, 0x1c2030], alpha: 0.12, turbulence: 2.2 * s, wind: 1.2, grow: 3.2,
      additive: false, taper: 0, seed: 3 });
    this.sparks = new FireParticles({ count: 150, radius: 1.2 * s, height: 15 * s, size: 0.16 * s, speed: 0.22,
      colors: [0xfff2b0, 0xff9a2a, 0xff3a05], alpha: 1, turbulence: 2.6 * s, wind: 1.6, taper: 0.2, seed: 4 });
    this.sparks.material.uniforms.uIntensity.value = 2.0;
    this.core.material.uniforms.uIntensity.value = 1.0;
    this.group.add(this.smoke, this.flame, this.core, this.sparks);
    this.particles = [this.smoke, this.flame, this.core, this.sparks];
    this._alpha = [this.smoke, this.flame, this.core, this.sparks].map((p) => p.material.uniforms.uAlpha.value);
    this.smoke.renderOrder = 1; this.flame.renderOrder = 2; this.core.renderOrder = 3; this.sparks.renderOrder = 4;
  }

  _light() {
    const s = this.scale;
    this.light = new THREE.PointLight(0xff7a2a, 420, 70 * s, 1.7);
    this.light.position.set(0, 4.0 * s, 0);
    this.light.castShadow = true;
    this.light.shadow.mapSize.set(512, 512);
    this.light.shadow.camera.near = 0.6; this.light.shadow.camera.far = 32;
    this.light.shadow.bias = -0.002; this.light.shadow.normalBias = 0.04;
    this.group.add(this.light);
    // relleno superior, sin sombras (ilumina caras de la gente y los árboles cercanos)
    this.fill = new THREE.PointLight(0xffa24a, 60, 40 * s, 1.5);
    this.fill.position.set(0, 7 * s, 0);
    this.group.add(this.fill);
    this.baseIntensity = 420;
  }

  _glow() {
    const s = this.scale;
    const mat = new THREE.MeshBasicMaterial({
      map: TextureFactory.groundGlow(), color: 0xff7a1e, transparent: true, opacity: 0.45,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(30 * s, 30 * s), mat);
    this.glow.rotation.x = -Math.PI / 2; this.glow.position.y = 0.07;
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: TextureFactory.softDot(256), color: 0xff9640, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.halo.scale.setScalar(9 * s); this.halo.position.y = 3 * s;
    this.group.add(this.glow, this.halo);
  }

  setShadows(on) { this.light.castShadow = on; }

  /** Enciende/apaga la fogata (0..1). De día solo queda un hilo de humo y brasas frías. */
  setLevel(k) {
    this.level = k;
    const on = k > 0.02;
    [this.flame, this.core, this.sparks, this.glow, this.halo, this.embers].forEach((o) => { o.visible = on; });
    const [sm, fl, co, sp] = this._alpha;
    this.smoke.material.uniforms.uAlpha.value = sm * (0.18 + 0.82 * k);
    this.flame.material.uniforms.uAlpha.value = fl * k;
    this.core.material.uniforms.uAlpha.value = co * k;
    this.sparks.material.uniforms.uAlpha.value = sp * k;
    this.logMat.color.setHex(0x3d2f26).lerp(new THREE.Color(0x2e2620), 1 - k); // troncos carbonizados
  }

  update(dt, time, engine) {
    // parpadeo natural: suma de senos de distinta frecuencia + ráfagas
    const f = 0.82 + 0.1 * Math.sin(time * 9.1) + 0.06 * Math.sin(time * 17.3 + 1.3) + 0.05 * Math.sin(time * 31.7)
      + (Math.sin(time * 2.1) > 0.92 ? 0.12 : 0);
    const L = this.level;
    // sombras de la fogata (6 pasadas de cubo): solo de cerca, con la fogata encendida y a mitad de cadencia
    const near = engine.camera.position.distanceToSquared(this.group.position) < 55 * 55;
    this.light.shadow.autoUpdate = L > 0.05 && near && engine.frame % 2 === 0;
    this.light.intensity = this.baseIntensity * f * L;
    this.fill.intensity = 60 * f * L;
    this.light.position.x = Math.sin(time * 3.3) * 0.4; this.light.position.z = Math.cos(time * 2.7) * 0.4;
    this.glow.material.opacity = (0.3 + 0.2 * f) * L;
    this.halo.material.opacity = (0.12 + 0.12 * f) * L;
    this.embers.material.opacity = 0.6 + 0.3 * Math.sin(time * 5 + 1) * Math.sin(time * 3.3);
    this.logMat.emissiveIntensity = (0.05 + 0.1 * f) * L;
    const px = engine.renderer.domElement.height * 0.5 / Math.tan(THREE.MathUtils.degToRad(engine.camera.fov) / 2);
    for (const p of this.particles) p.tick(time, px);
  }
}

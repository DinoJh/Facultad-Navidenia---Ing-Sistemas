import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { TextureFactory } from '../core/TextureFactory.js';
import { Rng } from '../utils/math.js';

/**
 * Nevada en GPU: una caja de copos que se repite alrededor de la cámara (wrap con mod),
 * cada copo con su velocidad, deriva y tamaño. Los copos cercanos a la fogata se tiñen de naranja.
 */
export class Snow extends Entity {
  constructor({ count = 9000, box = [90, 45, 90], fire = new THREE.Vector3() } = {}) {
    super('Snow');
    const rng = new Rng(99);
    const pos = new Float32Array(count * 3), seed = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      pos.set([rng.range(0, box[0]), rng.range(0, box[1]), rng.range(0, box[2])], i * 3);
      seed.set([rng.next(), rng.range(0.6, 1.4)], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...box) },
        uFire: { value: fire.clone() }, uScale: { value: 600 }, uMap: { value: TextureFactory.snowflake() },
        uWind: { value: new THREE.Vector2(1.2, 0.4) }, uFlicker: { value: 1 },
      },
      vertexShader: /* glsl */`
        attribute vec2 aSeed; uniform float uTime, uScale, uFlicker; uniform vec3 uCam, uBox, uFire; uniform vec2 uWind;
        varying float vA; varying vec3 vTint;
        void main(){
          vec3 p = position;
          p.y -= uTime * (1.1 + aSeed.y * 1.3);
          p.x += uTime * uWind.x + sin(uTime * 0.8 + aSeed.x * 30.0) * 0.9;
          p.z += uTime * uWind.y + cos(uTime * 0.7 + aSeed.x * 20.0) * 0.9;
          // envolver alrededor de la cámara
          p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = distance(p, uFire);
          float warm = smoothstep(26.0, 3.0, d) * uFlicker;
          vTint = mix(vec3(0.82, 0.9, 1.0), vec3(1.0, 0.6, 0.25) * 1.6, warm);
          float edge = 1.0 - smoothstep(0.35, 0.5, abs(p.y - uCam.y) / uBox.y);
          vA = (0.55 + 0.45 * aSeed.x) * (1.0 - smoothstep(30.0, 44.0, -mv.z)) * (1.0 - smoothstep(0.0, 0.8, -mv.z)*0.0) * edge;
          gl_PointSize = clamp((0.05 + 0.05 * aSeed.y) * uScale / -mv.z, 1.5, 9.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap; varying float vA; varying vec3 vTint;
        void main(){ float m = texture2D(uMap, gl_PointCoord).r; gl_FragColor = vec4(vTint, m * vA * 0.85); }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    this.group.add(this.points);
  }

  setEnabled(v) { this.group.visible = v; }

  update(dt, time, engine) {
    const u = this.mat.uniforms;
    u.uTime.value = time;
    u.uCam.value.copy(engine.camera.position);
    u.uScale.value = engine.renderer.domElement.height * 0.5 / Math.tan(THREE.MathUtils.degToRad(engine.camera.fov) / 2);
    u.uFlicker.value = 0.8 + 0.2 * Math.sin(time * 9);
  }
}

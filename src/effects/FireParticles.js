import * as THREE from 'three';
import { TextureFactory } from '../core/TextureFactory.js';
import { Rng } from '../utils/math.js';

/**
 * Sistema de partículas en GPU (todo el movimiento ocurre en el vertex shader).
 * Cada partícula tiene una "semilla" y su edad es fract(t*vel + semilla): ciclo infinito sin CPU.
 * Con distintos parámetros produce llamas, humo o chispas.
 */
export class FireParticles extends THREE.Points {
  /**
   * @param {object} o
   * @param {number} o.count  número de partículas
   * @param {number} o.radius radio de emisión en la base
   * @param {number} o.height altura máxima del recorrido
   * @param {number} o.size   tamaño base en metros
   * @param {number} o.speed  ciclos por segundo
   * @param {number[]} o.colors tres colores (inicio, medio, fin) en hex
   * @param {number} o.alpha  opacidad máxima
   * @param {boolean} o.additive
   * @param {number} o.turbulence desvío lateral
   * @param {number} o.wind
   */
  constructor(o) {
    const rng = new Rng(o.seed ?? 3);
    const n = o.count;
    const seeds = new Float32Array(n * 4);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2), r = Math.sqrt(rng.next()) * o.radius;
      seeds.set([rng.next(), Math.cos(a) * r, Math.sin(a) * r, rng.range(0.7, 1.3)], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, o.height / 2, 0), o.height * 2 + o.radius);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uHeight: { value: o.height }, uSize: { value: o.size }, uSpeed: { value: o.speed },
        uTurb: { value: o.turbulence ?? 0.5 }, uWind: { value: o.wind ?? 0.3 }, uAlpha: { value: o.alpha ?? 1 },
        uScale: { value: 500 }, uMap: { value: TextureFactory.softDot(128) },
        uC0: { value: new THREE.Color(o.colors[0]) }, uC1: { value: new THREE.Color(o.colors[1]) },
        uC2: { value: new THREE.Color(o.colors[2]) }, uGrow: { value: o.grow ?? 0 },
        uTaper: { value: o.taper ?? 0.8 }, uIntensity: { value: 1 },
      },
      vertexShader: /* glsl */`
        attribute vec4 aSeed;
        uniform float uTime, uHeight, uSize, uSpeed, uTurb, uWind, uScale, uGrow, uTaper;
        varying float vAge; varying float vSeed;
        void main(){
          float age = fract(uTime * uSpeed * aSeed.w + aSeed.x);
          vAge = age; vSeed = aSeed.x;
          float t = age;
          vec3 p = vec3(aSeed.y, 0.0, aSeed.z) * (1.0 - t * uTaper);
          p.y = t * uHeight * (0.65 + 0.35 * aSeed.w);
          float ph = aSeed.x * 40.0;
          p.x += sin(uTime * 2.2 + ph) * uTurb * t + uWind * t * t * uHeight * 0.15;
          p.z += cos(uTime * 1.9 + ph * 1.3) * uTurb * t;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float s = uSize * (1.0 - t * (1.0 - uGrow)) * (0.7 + 0.6 * aSeed.w);
          if (uGrow > 1.0) s = uSize * mix(0.5, uGrow, t);
          gl_PointSize = s * uScale / -mv.z;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap; uniform vec3 uC0, uC1, uC2; uniform float uAlpha, uIntensity;
        varying float vAge; varying float vSeed;
        void main(){
          float m = texture2D(uMap, gl_PointCoord).r;
          vec3 c = vAge < 0.4 ? mix(uC0, uC1, vAge / 0.4) : mix(uC1, uC2, (vAge - 0.4) / 0.6);
          float fade = smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.55, 1.0, vAge));
          gl_FragColor = vec4(c * uIntensity, m * fade * uAlpha);
        }`,
      transparent: true, depthWrite: false,
      blending: o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    super(geo, mat);
    this.frustumCulled = false;
  }

  tick(time, pixelScale) {
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uScale.value = pixelScale;
  }
}

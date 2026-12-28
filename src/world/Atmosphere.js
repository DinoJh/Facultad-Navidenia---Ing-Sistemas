import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { TextureFactory } from '../core/TextureFactory.js';
import { Rng, lerp, smoothstep } from '../utils/math.js';

/**
 * Tres estados del cielo: DÍA, ATARDECER y NOCHE. El parámetro `mood` (0..1) recorre
 * 0 = día · 0.5 = atardecer · 1 = noche, interpolando entre estados contiguos.
 */
const STATES = {
  day: {
    zenith: '#2c72d0', mid: '#72b2ee', horizon: '#d6eafc', glow: '#fff1c4', glowAmt: 0.55, disc: 1,
    cloud: '#ffffff', cloudAmt: 0.95, fog: '#bdd5ea', fogDensity: 0.0016,
    hemiSky: '#dfe9fa', hemiGround: '#6f6a58', hemiInt: 0.85,
    key: '#fff0d6', keyInt: 2.3, stars: 0, exposure: 0.82, env: 0.85, moon: 0, halo: 0,
  },
  dusk: {
    zenith: '#17234f', mid: '#4a4684', horizon: '#ff9a5a', glow: '#ff7a3a', glowAmt: 1.0, disc: 0,
    cloud: '#ff9a6a', cloudAmt: 0.75, fog: '#53456b', fogDensity: 0.0030,
    hemiSky: '#8d84b8', hemiGround: '#3b2c33', hemiInt: 0.5,
    key: '#aebcff', keyInt: 0.55, stars: 0.35, exposure: 1.0, env: 0.32, moon: 0.6, halo: 0.2,
  },
  night: {
    zenith: '#030818', mid: '#0a1534', horizon: '#18284d', glow: '#2a4272', glowAmt: 0.25, disc: 0,
    cloud: '#2a3a66', cloudAmt: 0.5, fog: '#0c1630', fogDensity: 0.0034,
    hemiSky: '#43578f', hemiGround: '#131a26', hemiInt: 0.3,
    key: '#b9c8ff', keyInt: 1.15, stars: 1.0, exposure: 1.15, env: 0.2, moon: 1, halo: 0.4,
  },
};
const COLOR_KEYS = ['zenith', 'mid', 'horizon', 'glow', 'cloud', 'fog', 'hemiSky', 'hemiGround', 'key'];
const NUM_KEYS = ['glowAmt', 'disc', 'cloudAmt', 'fogDensity', 'hemiInt', 'keyInt', 'stars', 'exposure', 'env', 'moon', 'halo'];

const SKY_VERT = /* glsl */`
  varying vec3 vDir;
  void main(){
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position.z = gl_Position.w;
  }`;

const SKY_FRAG = /* glsl */`
  precision highp float;
  varying vec3 vDir;
  uniform vec3 uZenith, uMid, uHorizon, uGlow, uFog, uCloud;
  uniform vec3 uSunDir;
  uniform float uGlowAmt, uTime, uCloudAmt, uDisc;

  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
  }
  float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }

  void main(){
    vec3 d = normalize(vDir);
    float h = max(d.y, 0.0);
    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
    col = mix(col, uZenith, smoothstep(0.12, 0.85, h));

    float s = max(dot(d, normalize(uSunDir)), 0.0);
    col += uGlow * (pow(s, 5.0) * 0.55 + pow(s, 48.0) * 0.9) * uGlowAmt;
    col += vec3(1.0, 0.95, 0.8) * smoothstep(0.9993, 0.9998, s) * 6.0 * uDisc; // disco solar

    vec2 cp = d.xz / (d.y + 0.22) * 1.3 + vec2(uTime * 0.006, 0.0);
    float c = smoothstep(0.62 - uCloudAmt * 0.18, 0.84, fbm(cp * vec2(1.0, 2.2)));
    vec3 cloudCol = mix(uCloud, uGlow * 1.2, pow(s, 2.0) * uGlowAmt * (1.0 - uDisc));
    col = mix(col, cloudCol, c * 0.7 * smoothstep(0.02, 0.25, d.y) * (1.0 - smoothstep(0.6, 0.95, d.y)));

    col = mix(col, uFog, smoothstep(0.0, -0.12, d.y));
    gl_FragColor = vec4(col, 1.0);
  }`;

export class Atmosphere extends Entity {
  constructor(scene, renderer) {
    super('Atmosphere');
    this.scene = scene;
    this.renderer = renderer;
    this.mood = 0.6;
    this.dark = 1; // 0 = pleno día, 1 = noche (lo usan luces artificiales)
    this._envDirty = true;
    this._envTimer = 0;

    this.dayDir = new THREE.Vector3(0.5, 0.62, 0.6).normalize();     // sol alto, de frente a la fachada
    this.sunsetDir = new THREE.Vector3(0.35, 0.03, -1).normalize();   // ocaso detrás del edificio
    this.duskKeyDir = new THREE.Vector3(-0.25, 0.5, 0.82).normalize();
    this.moonDir = new THREE.Vector3(-0.42, 0.62, -0.66).normalize();
    this.keyDir = this.dayDir.clone();
    this.sunDir = this.dayDir.clone();

    const C = () => ({ value: new THREE.Color() });
    this.uniforms = {
      uZenith: C(), uMid: C(), uHorizon: C(), uGlow: C(), uFog: C(), uCloud: C(),
      uSunDir: { value: this.sunDir }, uGlowAmt: { value: 1 }, uTime: { value: 0 },
      uCloudAmt: { value: 1 }, uDisc: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat);
    this.dome.renderOrder = -10; this.dome.frustumCulled = false;
    this.group.add(this.dome);

    this._buildStars();
    this._buildMoon();
    this._buildLights();
    scene.fog = new THREE.FogExp2(0x101830, 0.003);
    this._buildEnvMap();
    this.setMood(this.mood);
  }

  _buildStars() {
    const rng = new Rng(77), n = 1800;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = rng.range(0.03, 1), a = rng.range(0, Math.PI * 2), r = Math.sqrt(1 - u * u);
      pos.set([Math.cos(a) * r * 850, u * 850, Math.sin(a) * r * 850], i * 3);
      const t = rng.next(), k = rng.range(0.5, 1);
      col.set([k * (0.8 + 0.2 * t), k * 0.9, k * (1 - 0.2 * t)], i * 3);
      size[i] = rng.range(1.0, 2.6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    this.starMat = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 1 }, uTime: { value: 0 }, uPx: { value: this.renderer.getPixelRatio() } },
      vertexShader: /* glsl */`
        attribute float size; varying vec3 vCol; varying float vTw; uniform float uTime, uPx;
        void main(){ vCol = color; vTw = 0.75 + 0.25*sin(uTime*2.0 + position.x*0.37 + position.z*0.11);
          vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          gl_Position.z = gl_Position.w; gl_PointSize = size * uPx; }`,
      fragmentShader: /* glsl */`
        varying vec3 vCol; varying float vTw; uniform float uOpacity;
        void main(){ float d = length(gl_PointCoord - 0.5); if(d > 0.5) discard;
          gl_FragColor = vec4(vCol * 1.4, smoothstep(0.5, 0.0, d) * uOpacity * vTw); }`,
      transparent: true, depthWrite: false, vertexColors: true, fog: false,
    });
    this.stars = new THREE.Points(g, this.starMat);
    this.stars.frustumCulled = false; this.stars.renderOrder = -9;
    this.group.add(this.stars);
  }

  _buildMoon() {
    this.moon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: TextureFactory.moon(), transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    this.moon.scale.setScalar(48); this.moon.renderOrder = -8;
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      map: TextureFactory.softDot(256), color: 0x9fb4ff, transparent: true, opacity: 0.35,
      depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false,
    }));
    this.halo.scale.setScalar(380); this.halo.renderOrder = -9;
    this.group.add(this.moon, this.halo);
  }

  _buildLights() {
    this.hemi = new THREE.HemisphereLight(0x8d84b8, 0x3b2c33, 0.9);
    this.keyLight = new THREE.DirectionalLight(0xffffff, 1);
    this.keyLight.castShadow = true;
    const s = this.keyLight.shadow;
    s.mapSize.set(2048, 2048);
    s.camera.near = 1; s.camera.far = 300;
    const e = 80;
    s.camera.left = -e; s.camera.right = e; s.camera.top = e; s.camera.bottom = -e;
    s.bias = -0.0004; s.normalBias = 0.05;
    this.keyLight.target = new THREE.Object3D();
    this.group.add(this.hemi, this.keyLight, this.keyLight.target);
    this.moonLight = this.keyLight; // alias
  }

  _buildEnvMap() {
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envScene = new THREE.Scene();
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.dome.material));
  }

  _refreshEnv() {
    const old = this.envRT;
    this.envRT = this.pmrem.fromScene(this.envScene, 0.02);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = this.envIntensity;
    old?.dispose();
  }

  /** Mezcla de los tres estados según `mood`. */
  _blend(m) {
    const [a, b, k] = m < 0.5 ? [STATES.day, STATES.dusk, m / 0.5] : [STATES.dusk, STATES.night, (m - 0.5) / 0.5];
    const out = {};
    for (const key of NUM_KEYS) out[key] = lerp(a[key], b[key], k);
    for (const key of COLOR_KEYS) out[key] = new THREE.Color(a[key]).lerp(new THREE.Color(b[key]), k);
    out.k = k;
    return out;
  }

  setMood(m) {
    this.mood = m;
    const s = this._blend(m), u = this.uniforms;
    u.uZenith.value.copy(s.zenith); u.uMid.value.copy(s.mid); u.uHorizon.value.copy(s.horizon);
    u.uGlow.value.copy(s.glow); u.uFog.value.copy(s.fog); u.uCloud.value.copy(s.cloud);
    u.uGlowAmt.value = s.glowAmt; u.uCloudAmt.value = s.cloudAmt; u.uDisc.value = s.disc;
    this.scene.fog.color.copy(s.fog); this.scene.fog.density = s.fogDensity;
    this.hemi.color.copy(s.hemiSky); this.hemi.groundColor.copy(s.hemiGround); this.hemi.intensity = s.hemiInt;
    this.keyLight.color.copy(s.key); this.keyLight.intensity = s.keyInt;
    this.starMat.uniforms.uOpacity.value = s.stars;
    this.renderer.toneMappingExposure = s.exposure;
    this.envIntensity = s.env;
    this.moon.material.opacity = s.moon; this.moon.visible = s.moon > 0.01;
    this.halo.material.opacity = s.halo; this.halo.visible = s.halo > 0.01;

    // posición del sol/ocaso y de la luz principal
    if (m < 0.5) {
      const k = m / 0.5;
      this.sunDir.copy(this.dayDir).lerp(this.sunsetDir, smoothstep(0.1, 1, k)).normalize();
      this.keyDir.copy(this.dayDir).lerp(this.duskKeyDir, k).normalize();
    } else {
      const k = (m - 0.5) / 0.5;
      this.sunDir.copy(this.sunsetDir); this.sunDir.y = lerp(0.03, -0.25, k); this.sunDir.normalize();
      this.keyDir.copy(this.duskKeyDir).lerp(this.moonDir, k).normalize();
    }
    this.dark = smoothstep(0.32, 0.66, m);
    this._envDirty = true;
    this.onChange?.(this);
  }

  setShadows(on) { this.keyLight.castShadow = on; }

  update(dt, time, engine) {
    // el mapa de sombras del sol/luna se refresca 1 de cada 3 cuadros (la escena casi no cambia)
    this.keyLight.shadow.autoUpdate = engine.frame % 3 === 0;
    const cam = engine.camera.position;
    this.dome.position.copy(cam); this.stars.position.copy(cam);
    this.moon.position.copy(cam).addScaledVector(this.moonDir, 800);
    this.moon.quaternion.copy(engine.camera.quaternion);
    this.halo.position.copy(this.moon.position); this.halo.quaternion.copy(engine.camera.quaternion);
    this.uniforms.uTime.value = time; this.starMat.uniforms.uTime.value = time;

    const snap = 4;
    const cx = Math.round(cam.x / snap) * snap, cz = Math.round(cam.z / snap) * snap;
    this.keyLight.target.position.set(cx, 0, cz);
    this.keyLight.position.copy(this.keyLight.target.position).addScaledVector(this.keyDir, 170);
    this.keyLight.target.updateMatrixWorld();

    this._envTimer += dt;
    if (this._envDirty && this._envTimer > 0.25) { this._envDirty = false; this._envTimer = 0; this._refreshEnv(); }
  }
}

import * as THREE from 'three';
import { Entity } from '../core/Entity.js';
import { Rng } from '../utils/math.js';

const SKIN = [0xf0c7a0, 0xd9a47a, 0xb87d56, 0x8d5a3b, 0xe8b98f];
const mat = (color, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough });

/**
 * Persona estilizada armada con primitivas y articulaciones jerárquicas
 * (hombros, codos, caderas, rodillas, cuello). Cada pose define los ángulos
 * y una animación ligera (respiración, gestos, mirar la fogata).
 *
 * El origen del grupo está en los pies (de pie) o en el asiento (sentado).
 */
export class Person extends Entity {
  /**
   * @param {object} o
   * @param {'sit'|'stand'|'wave'|'drink'|'talk'|'guitar'} o.pose
   * @param {number} o.shirt color de abrigo
   * @param {'santa'|'beanie'|'none'|'antlers'} o.hat
   */
  constructor(o = {}) {
    super('Person');
    const rng = new Rng(o.seed ?? 1);
    this.pose = o.pose ?? 'stand';
    this.phase = rng.range(0, 10);
    this.rng = rng;
    this.scaleK = o.scale ?? 1;
    const skin = mat(o.skin ?? rng.pick(SKIN), 0.6);
    const coat = mat(o.shirt ?? 0x3355aa, 0.9);
    const pants = mat(o.pants ?? 0x222a3a, 0.9);
    const dark = mat(0x15171c, 0.8);
    const hair = mat(o.hair ?? rng.pick([0x1a1410, 0x3a2a1c, 0x6a4a2a, 0xb8905a, 0x222222]), 0.9);
    const scarfM = mat(o.scarf ?? 0xc0282d, 0.95);

    const body = new THREE.Group(); this.body = body;
    this.group.add(body);
    const sclera = mat(0xf4f1ea, 0.4), iris = mat(o.eyes ?? 0x3a2a1c, 0.35);
    const coatDark = mat(new THREE.Color(o.shirt ?? 0x3355aa).multiplyScalar(0.6), 0.9);
    const glove = mat(o.glove ?? 0x24262b, 0.85);

    // pelvis
    this.hips = new THREE.Group(); this.hips.position.y = 0.92; body.add(this.hips);
    const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.12, 4, 10), pants);
    pelvis.rotation.z = Math.PI / 2; this.hips.add(pelvis);

    // torso: abrigo acolchado (superficie de revolución) con bandas, cierre, cuello alto y capucha
    this.spine = new THREE.Group(); this.spine.position.y = 0.05; this.hips.add(this.spine);
    const prof = [[0.01, -0.1], [0.205, -0.1], [0.23, 0.0], [0.222, 0.16], [0.205, 0.32], [0.215, 0.46], [0.19, 0.55], [0.12, 0.6], [0.01, 0.62]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const torso = new THREE.Mesh(new THREE.LatheGeometry(prof, 22), coat);
    torso.scale.set(0.88, 1, 0.7); this.spine.add(torso);
    for (const y of [0.0, 0.13, 0.26, 0.39]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.218 - Math.abs(y - 0.2) * 0.04, 0.009, 6, 24), coatDark);
      band.rotation.x = Math.PI / 2; band.position.y = y; band.scale.set(0.88, 0.7, 1); this.spine.add(band);
    }
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.6, 0.012), mat(0x9aa0a8, 0.4)); zip.position.set(0, 0.25, 0.16); this.spine.add(zip);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.05, 8, 18), coat); collar.rotation.x = Math.PI / 2; collar.position.y = 0.6; collar.scale.set(1, 0.9, 1); this.spine.add(collar);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), coat); hood.scale.set(1.1, 0.7, 0.6); hood.position.set(0, 0.57, -0.15); this.spine.add(hood);
    for (const sx of [-1, 1]) { const pk = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, 0.02), coatDark); pk.position.set(sx * 0.11, 0.1, 0.175); pk.rotation.z = -sx * 0.2; this.spine.add(pk); }

    // cuello y cabeza
    this.neck = new THREE.Group(); this.neck.position.y = 0.64; this.spine.add(this.neck);
    const neckM = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 10), skin); neckM.position.y = 0.0; this.neck.add(neckM);
    if (o.scarf !== null) {
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.045, 8, 18), scarfM);
      scarf.rotation.x = Math.PI / 2; scarf.position.y = -0.03; this.neck.add(scarf);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.025), scarfM); tail.position.set(0.07, -0.2, 0.15); tail.rotation.z = 0.08; this.neck.add(tail);
    }
    this.head = new THREE.Group(); this.head.position.y = 0.155; this.head.scale.setScalar(0.9); this.neck.add(this.head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.108, 22, 16), skin);
    skull.scale.set(0.9, 1.07, 1.0); this.head.add(skull);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), skin); jaw.scale.set(0.95, 0.8, 0.95); jaw.position.set(0, -0.055, 0.018); this.head.add(jaw);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), skin); ear.scale.set(0.5, 1, 0.8); ear.position.set(sx * 0.097, -0.005, 0); this.head.add(ear);
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), sclera); ew.scale.set(0.9, 0.55, 0.4); ew.position.set(sx * 0.04, 0.022, 0.093); this.head.add(ew);
      const ir = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 6), iris); ir.position.set(sx * 0.04, 0.022, 0.1); this.head.add(ir);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.01), hair); brow.position.set(sx * 0.042, 0.053, 0.099); brow.rotation.z = sx * 0.12; this.head.add(brow);
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.04, 8), skin); nose.position.set(0, -0.008, 0.112); nose.rotation.x = Math.PI / 2 - 0.35; this.head.add(nose);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.006, 0.008), mat(0x8a3a3a, 0.6)); mouth.position.set(0, -0.058, 0.096); this.head.add(mouth);
    // peinado
    const style = o.hairStyle ?? 'short';
    if (style !== 'bald') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.116, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hair);
      cap.scale.set(0.93, 1.1, 1.03); cap.rotation.x = -0.22; cap.position.y = 0.012; this.head.add(cap);
      const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.025, 0.05), hair); fringe.position.set(0, 0.078, 0.082); fringe.rotation.x = 0.3; this.head.add(fringe);
      if (style === 'long' || style === 'ponytail') {
        const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, style === 'long' ? 0.2 : 0.08, 4, 10), hair);
        back.position.set(0, style === 'long' ? -0.1 : -0.02, -0.06); back.scale.set(1, 1, 0.75); this.head.add(back);
        if (style === 'ponytail') { const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.16, 4, 8), hair); tail.position.set(0, -0.08, -0.15); tail.rotation.x = 0.4; this.head.add(tail); }
      }
    }
    if (false && o.beard) {
      const bd = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 10, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.5), hair);
      bd.scale.set(0.98, 1, 1.02); bd.position.set(0, -0.045, 0.015); this.head.add(bd);
    }
    if (o.glasses) {
      const fm = mat(0x15171c, 0.4);
      for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 6, 16), fm); r.position.set(sx * 0.044, 0.024, 0.104); this.head.add(r); }
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.004), fm); br.position.set(0, 0.03, 0.106); this.head.add(br);
    }
    this._hat(o.hat ?? 'none', rng);

    // brazos
    this.arms = [-1, 1].map((side) => this._arm(side, coat, glove));
    // piernas
    this.legs = [-1, 1].map((side) => this._leg(side, pants, dark));

    if (o.name) this._label(o.name);
    if (o.mug !== false && ['drink', 'sit', 'talk'].includes(this.pose) && (o.mug ?? true)) this._mug();
    this.group.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    if (this.label) this.label.userData.keep = true;
    this.group.scale.setScalar(this.scaleK);
    this.lookTarget = o.lookAt ?? null;
    this._applyPose();
  }

  _hat(kind, rng) {
    const red = mat(0xc4161c, 0.9), white = mat(0xf6f6f6, 1);
    if (kind === 'santa') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.3, 14), red);
      cone.position.set(0, 0.2, -0.03); cone.rotation.x = -0.35;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.03, 8, 18), white);
      rim.rotation.x = Math.PI / 2 - 0.1; rim.position.y = 0.1;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), white); pom.position.set(0, 0.34, -0.12);
      this.head.add(cone, rim, pom);
    } else if (kind === 'beanie') {
      const c = rng.pick([0x2a5d9f, 0x1f7a4a, 0xd0792a, 0x7a2a8a]);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.128, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(c, 1));
      b.scale.set(1, 1.05, 1.05); b.position.y = 0.01;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), white); pom.position.y = 0.14;
      this.head.add(b, pom);
    } else if (kind === 'antlers') {
      const brown = mat(0x6a4a2a, 0.9);
      for (const sx of [-1, 1]) {
        const a = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.2, 6), brown);
        a.position.set(sx * 0.07, 0.15, 0); a.rotation.z = -sx * 0.5; this.head.add(a);
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.01, 0.1, 6), brown);
        b.position.set(sx * 0.12, 0.2, 0); b.rotation.z = sx * 0.4; this.head.add(b);
      }
    }
  }

  _arm(side, coat, glove) {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 0.215, 0.5, 0); this.spine.add(shoulder);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), coat); shoulder.add(cap);
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.053, 0.2, 4, 12), coat); up.position.y = -0.14; shoulder.add(up);
    const elbow = new THREE.Group(); elbow.position.y = -0.3; shoulder.add(elbow);
    const lo = new THREE.Mesh(new THREE.CapsuleGeometry(0.047, 0.19, 4, 12), coat); lo.position.y = -0.13; elbow.add(lo);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.011, 6, 14), glove); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.255; elbow.add(cuff);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), glove); hand.position.y = -0.295; hand.scale.set(0.85, 1.15, 0.75); elbow.add(hand);
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.03, 3, 6), glove); thumb.position.set(side * -0.03, -0.29, 0.035); thumb.rotation.z = side * 0.5; elbow.add(thumb);
    return { shoulder, elbow, hand };
  }

  _leg(side, pants, shoe) {
    const hip = new THREE.Group(); hip.position.set(side * 0.095, -0.02, 0); this.hips.add(hip);
    const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.073, 0.3, 4, 12), pants); th.position.y = -0.2; hip.add(th);
    const knee = new THREE.Group(); knee.position.y = -0.42; hip.add(knee);
    const sh = new THREE.Mesh(new THREE.CapsuleGeometry(0.057, 0.3, 4, 12), pants); sh.position.y = -0.18; knee.add(sh);
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.072, 0.2, 12), shoe); boot.position.y = -0.33; knee.add(boot);
    const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.09, 4, 10), shoe); toe.rotation.x = Math.PI / 2; toe.position.set(0, -0.4, 0.075); toe.scale.set(1, 1, 0.8); knee.add(toe);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.025, 0.26), mat(0x6b6b6b, 0.9)); sole.position.set(0, -0.435, 0.07); knee.add(sole);
    return { hip, knee, foot: toe };
  }

  /** Etiqueta con el nombre sobre la cabeza. */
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

  _mug() {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.09, 10),
      new THREE.MeshStandardMaterial({ color: 0xf3ece0, roughness: 0.5 }));
    m.position.set(0, -0.3, 0.04);
    const steam = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.005, 10),
      new THREE.MeshStandardMaterial({ color: 0x5a2a12, emissive: 0x2a0d02 }));
    steam.position.y = 0.04; m.add(steam);
    this.arms[1].elbow.add(m);
  }

  _applyPose() {
    const [L, R] = this.arms, [lL, lR] = this.legs;
    const set = (g, x = 0, y = 0, z = 0) => g.rotation.set(x, y, z);
    // reposo común
    this.arms.forEach((a) => { set(a.shoulder, 0, 0, 0); set(a.elbow, 0, 0, 0); });
    this.legs.forEach((l) => { set(l.hip); set(l.knee); });
    switch (this.pose) {
      case 'sit':
        this.legs.forEach((l) => { set(l.hip, -1.5, 0, 0); set(l.knee, 1.5, 0, 0); });
        set(L.shoulder, -0.5, 0, 0.1); set(L.elbow, -1.1, 0, 0);
        set(R.shoulder, -0.6, 0, -0.1); set(R.elbow, -1.3, 0, 0);
        this.spine.rotation.x = 0.08;
        break;
      case 'stand':
        set(L.shoulder, 0, 0, 0.08); set(R.shoulder, 0, 0, -0.08);
        set(L.elbow, -0.2); set(R.elbow, -0.2);
        break;
      case 'wave':
        set(L.shoulder, 0, 0, 0.08); set(R.shoulder, 0, 0, -2.5); set(R.elbow, 0, 0, -0.5);
        break;
      case 'drink':
        set(L.shoulder, -0.3, 0, 0.1); set(L.elbow, -1.2);
        set(R.shoulder, -0.5, 0, -0.1); set(R.elbow, -1.5);
        break;
      case 'talk':
        set(L.shoulder, -0.5, 0, 0.2); set(L.elbow, -1.0);
        set(R.shoulder, -0.4, 0, -0.2); set(R.elbow, -1.2);
        break;
      default: break;
    }
  }

  /** Ajusta cuerpo/cabeza para mirar hacia un punto del mundo (solo giro vertical del eje Y). */
  lookAtPoint(p) {
    this.group.updateWorldMatrix(true, false);
    const w = new THREE.Vector3(); this.group.getWorldPosition(w);
    this.group.rotation.y = Math.atan2(p.x - w.x, p.z - w.z);
  }

  update(dt, time) {
    const t = time + this.phase;
    const [L, R] = this.arms;
    const breathe = Math.sin(t * 1.7) * 0.012;
    this.spine.scale.set(1 + breathe, 1 + breathe * 0.5, 1 + breathe);
    // mirada: ligero vaivén, a veces gira hacia un vecino
    this.head.rotation.y = Math.sin(t * 0.45) * 0.35 * (Math.sin(t * 0.13) > 0 ? 1 : 0.4);
    this.head.rotation.x = 0.05 + Math.sin(t * 0.9) * 0.03;
    switch (this.pose) {
      case 'wave':
        R.shoulder.rotation.z = -2.5 + Math.sin(t * 5) * 0.12;
        R.elbow.rotation.z = -0.5 + Math.sin(t * 7) * 0.45;
        break;
      case 'drink': {
        const k = Math.max(0, Math.sin(t * 0.6));
        R.shoulder.rotation.x = -0.5 - k * 1.1; R.elbow.rotation.x = -1.5 - k * 0.3;
        this.head.rotation.x = 0.05 - k * 0.2;
        break;
      }
      case 'talk':
        L.elbow.rotation.x = -1.0 + Math.sin(t * 2.3) * 0.25; R.elbow.rotation.x = -1.2 + Math.sin(t * 1.9 + 1) * 0.3;
        L.shoulder.rotation.z = 0.2 + Math.sin(t * 2.1) * 0.12;
        break;
      case 'sit': {
        const k = Math.max(0, Math.sin(t * 0.35 + 1));
        R.shoulder.rotation.x = -0.6 - k * 0.9; // de vez en cuando sorbe de la taza
        R.elbow.rotation.x = -1.3 - k * 0.4;
        break;
      }
      default:
        this.body.rotation.z = Math.sin(t * 0.6) * 0.012;
    }
  }
}

import * as THREE from 'three';
import { Entity } from '../core/Entity.js';

/**
 * Letrero de la EPIS (como el de la entrada real): tablero verde con el logo y el nombre de la escuela,
 * dos postes oscuros y un tejadillo de calamina roja.
 */
export class Sign extends Entity {
  constructor({ position, rotationY = 0, width = 2.7, height = 1.5 } = {}) {
    super('Sign');
    this.group.position.copy(position); this.group.rotation.y = rotationY;

    const W = 1024, H = Math.round(1024 * height / width), c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#2f7d32'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#d7e8a3'; g.lineWidth = 8; g.strokeRect(14, 14, W - 28, H - 28);
    // logo: engranaje con "D"
    const cx = W / 2, cy = H * 0.27, R = H * 0.17;
    g.fillStyle = '#f2f6ff'; g.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? R * 0.82 : R; g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    g.closePath(); g.fill();
    g.fillStyle = '#2f7d32'; g.beginPath(); g.arc(cx, cy, R * 0.62, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f2f6ff'; g.font = '900 ' + Math.round(R * 1.1) + 'px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('D', cx, cy + 2);
    g.fillStyle = '#f4f1a8'; g.font = '800 ' + Math.round(H * 0.105) + 'px Arial, sans-serif';
    ['ESCUELA PROFESIONAL DE:', 'INGENIERÍA DE SISTEMAS', 'UNA - PUNO'].forEach((t, i) => g.fillText(t, W / 2, H * (0.55 + i * 0.14)));
    g.fillStyle = '#e8f4d0'; g.font = '600 ' + Math.round(H * 0.045) + 'px Arial, sans-serif';
    g.fillText('sistemas.unap.edu.pe', W / 2, H * 0.94);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;

    this.mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.7, metalness: 0.3 });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.06), [dark, dark, dark, dark, this.mat, this.mat]);
    const py = 0.95 + height / 2;
    panel.position.y = py; panel.castShadow = true; this.group.add(panel);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, py + height / 2 + 0.25, 0.09), dark);
      post.position.set(s * (width / 2 + 0.05), (py + height / 2 + 0.25) / 2, 0); post.castShadow = true; this.group.add(post);
    }
    // tejadillo de calamina roja
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xa8432b, roughness: 0.7, metalness: 0.2, flatShading: true });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.05, 0.9), roofMat);
    roof.position.set(0, py + height / 2 + 0.28, 0.12); roof.rotation.x = 0.28; roof.castShadow = true; this.group.add(roof);
    for (let i = 0; i < 14; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.9), roofMat);
      rib.position.set(-width / 2 - 0.2 + (i / 13) * (width + 0.4), py + height / 2 + 0.31, 0.12); rib.rotation.x = 0.28; this.group.add(rib);
    }
    // bordillo amarillo al pie
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.18, 0.5), new THREE.MeshStandardMaterial({ color: 0xd8b52c, roughness: 0.8 }));
    kerb.position.set(0, 0.09, 0.3); this.group.add(kerb);
    this.setLevel(0);
  }

  setLevel(k) { this.mat.emissiveIntensity = 0.1 + 0.35 * k; }
}

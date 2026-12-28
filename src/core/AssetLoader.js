import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Carga de recursos con progreso global (modelo glTF + JSON). */
export class AssetLoader {
  constructor() {
    this.gltf = new GLTFLoader();
    this.progress = new Map();
    this.onProgress = null;
  }

  _report(key, loaded, total) {
    this.progress.set(key, total ? loaded / total : 0);
    const vals = [...this.progress.values()];
    this.onProgress?.(vals.reduce((a, b) => a + b, 0) / vals.length);
  }

  loadGLTF(url) {
    return new Promise((res, rej) =>
      this.gltf.load(url, res, (e) => this._report(url, e.loaded, e.total || 13e6), rej));
  }

  async loadJSON(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`No se pudo cargar ${url}`);
    return r.json();
  }
}

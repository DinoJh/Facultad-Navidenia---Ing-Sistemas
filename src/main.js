import * as THREE from 'three';
import { Engine } from './core/Engine.js';
import { AssetLoader } from './core/AssetLoader.js';
import { Colliders } from './core/Colliders.js';
import { World } from './world/World.js';
import { CameraController } from './controls/CameraController.js';
import { FireAudio } from './effects/FireAudio.js';
import { Footsteps } from './effects/Footsteps.js';
import { Hud } from './ui/Hud.js';
import { CONFIG } from './config.js';

async function bootstrap() {
  const fill = document.getElementById('loader-fill');
  const text = document.getElementById('loader-text');
  const engine = new Engine(document.getElementById('scene'));

  const loader = new AssetLoader();
  loader.onProgress = (p) => { fill.style.width = `${Math.round(p * 90)}%`; };
  text.textContent = 'Descargando el edificio…';
  const [gltf, lights, xbot, michelle] = await Promise.all([
    loader.loadGLTF(CONFIG.gltf.facultad), loader.loadJSON(CONFIG.gltf.luces),
    loader.loadGLTF(CONFIG.gltf.xbot).catch(() => null), loader.loadGLTF(CONFIG.gltf.michelle).catch(() => null),
  ]);

  text.textContent = 'Construyendo el campus, el bosque y la fogata…';
  await new Promise((r) => setTimeout(r, 30));
  const colliders = new Colliders();
  const world = new World(engine, colliders);
  world.build({ gltf, lights, people: xbot && michelle ? { xbot, michelle } : null });

  const camera = new CameraController(engine, colliders);
  engine.add({ update: (dt) => camera.update(dt) });
  camera.onInteract = () => world.interact();
  camera.onDigit = (k) => world.elevatorKey(k);
  camera.onClick = () => world.click();
  const toast = document.getElementById('toast'); let tt;
  world.onMessage = (t) => { toast.textContent = t; toast.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => toast.classList.remove('on'), 2600); };
  const audio = new FireAudio(world.firePos.clone().setY(1));
  engine.add({ update: () => audio.update(engine.camera.position) });
  const steps = new Footsteps(camera, colliders);
  engine.add({ update: () => steps.update() });
  new Hud({ engine, camera, world, audio, steps });
  const prevMode = camera.onModeChange;
  camera.onModeChange = (m) => { prevMode?.(m); document.body.classList.toggle('walking', m === 'walk'); };

  fill.style.width = '100%';
  document.getElementById('hud').hidden = false;
  document.getElementById('loader').classList.add('done');
  engine.start();
  window.__epis = { engine, world, camera, steps, THREE }; // útil para depurar desde la consola
}

bootstrap().catch((err) => {
  console.error(err);
  document.getElementById('loader-text').textContent = 'Error: ' + err.message;
});

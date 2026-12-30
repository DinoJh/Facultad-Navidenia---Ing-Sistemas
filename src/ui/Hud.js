import { VIEWS } from '../controls/CameraController.js';

/** Interfaz HTML: botones de vistas, opciones de ambiente y contador de FPS. */
export class Hud {
  constructor({ engine, camera, world, audio, steps }) {
    const $ = (id) => document.getElementById(id);
    const box = $('view-buttons');
    VIEWS.forEach((v) => {
      const b = document.createElement('button');
      b.textContent = `${v.key} · ${v.name}`;
      b.onclick = () => camera.goTo(v);
      box.appendChild(b);
    });

    // paneles laterales plegados por defecto; se abren al pulsar su título
    document.querySelectorAll('#hud .panel').forEach((p) => {
      p.classList.add('collapsed');
      p.querySelector('h2').onclick = () => p.classList.toggle('collapsed');
    });

    const mood = $('mood');
    const setMood = (v) => { mood.value = v; world.setMood(parseFloat(v)); };
    mood.oninput = (e) => setMood(e.target.value);
    $('t-day').onclick = () => setMood(0);
    $('t-dusk').onclick = () => setMood(0.5);
    $('t-night').onclick = () => setMood(1);
    mood.value = world.atmosphere.mood;
    $('snow').onchange = (e) => world.snow.setEnabled(e.target.checked);
    $('bloom').onchange = (e) => engine.postfx.setBloomEnabled(e.target.checked);
    $('shadows').onchange = (e) => world.setShadows(e.target.checked);
    $('steps').onchange = (e) => steps?.setEnabled(e.target.checked);
    $('sound').onchange = (e) => audio.setEnabled(e.target.checked);
    const walk = $('walk');
    walk.onclick = () => camera.toggleWalk();
    const keys = $('keys'), k = (t) => `<kbd>${t}</kbd>`;
    const hint = (m) => {
      keys.innerHTML = m === 'walk'
        ? `<span>${k('W')}${k('A')}${k('S')}${k('D')} mover</span><span>${k('Shift')} correr</span><span>${k('Espacio')} saltar</span><span>${k('E')} abrir</span><span>${k('0')}–${k('4')} ascensor</span><span>${k('F')} salir</span>`
        : `<span>${k('F')} recorrer como persona</span><span>${k('H')} ocultar paneles</span>`;
    };
    hint('orbit');
    camera.onModeChange = (m) => {
      hint(m);
      walk.textContent = m === 'walk' ? '🧭 Volver a la órbita (F / Esc)' : '🚶 Recorrer en primera persona (F)';
      $('crosshair').hidden = m !== 'walk';
    };
    const fps = $('fps');
    engine.onFps = (v) => { fps.textContent = `${Math.round(v)} fps`; };
    window.addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'h') document.body.classList.toggle('hide-ui'); });
  }
}

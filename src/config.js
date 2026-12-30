/**
 * Parámetros globales y disposición del mundo.
 * Sistema de coordenadas: Three.js (Y arriba). El frente de la facultad mira a +Z.
 * (El .glb viene de Blender: x→x, z→y, y→-z.)
 */
export const CONFIG = {
  // Huella del edificio (de Blender: X -17.6..19.4, Y 0.7..47)
  building: { minX: -17.6, maxX: 19.4, frontZ: -0.7, backZ: -47 },

  plaza: { minX: -27, maxX: 28, minZ: -0.7, maxZ: 21 },
  fire: { x: -40, z: -14, clearingRadius: 15 }, // al costado izquierdo de la facultad
  road: { z: 40, width: 12 },
  parking: { minX: 30, maxX: 66, minZ: 2, maxZ: 28 },
  playerLimit: 110, // radio máximo caminable desde el centro
  mountainRadius: 520,

  // BASE_URL permite servir el sitio desde una subcarpeta (GitHub Pages)
  gltf: {
    facultad: `${import.meta.env.BASE_URL}models/facultad.glb`, luces: `${import.meta.env.BASE_URL}models/luces.json`,
    xbot: `${import.meta.env.BASE_URL}models/people/Xbot.glb`, michelle: `${import.meta.env.BASE_URL}models/people/Michelle.glb`,
  },
};

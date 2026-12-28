import { fbm, smoothstep } from '../utils/math.js';

/**
 * Altura del terreno en (x,z). El campus (plaza, fogata, calle) es plano;
 * detrás del edificio sube una ladera boscosa y a los lados hay lomas suaves.
 */
export function terrainHeight(x, z) {
  const d = Math.hypot(x, z - 20);
  let h = (fbm(x * 0.012, z * 0.012, 4, 4) - 0.45) * 22 * smoothstep(150, 330, d);
  // ladera detrás de la facultad
  const back = smoothstep(-62, -170, z);
  h += back * (30 + fbm(x * 0.018 + 3, z * 0.018, 4, 8) * 46);
  h += back * (fbm(x * 0.07, z * 0.07, 3, 2) - 0.5) * 7;
  // lomas laterales
  h += smoothstep(95, 190, Math.abs(x)) * smoothstep(18, -28, z) * (18 + fbm(x * 0.02, z * 0.02, 3, 6) * 22);
  return h - 0.04;
}

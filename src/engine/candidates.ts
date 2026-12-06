import type { Rect } from './geometry';

/** Escalas dos candidatos em relação ao visor. Menor que 1 significa "aproxime". */
export const SCALES = [1, 0.85, 0.7, 0.55] as const;

export type Candidate = { rect: Rect; scale: number };

/** Frames candidatos dentro do visor: 4 escalas numa grade de posições. */
export function generateCandidates(viewer: Rect, steps = 9): Candidate[] {
  const out: Candidate[] = [];
  for (const scale of SCALES) {
    const w = viewer.w * scale;
    const h = viewer.h * scale;
    const freeX = viewer.w - w;
    const freeY = viewer.h - h;
    const n = scale === 1 ? 1 : steps;
    for (let ix = 0; ix < n; ix++) {
      for (let iy = 0; iy < n; iy++) {
        const fx = n === 1 ? 0.5 : ix / (n - 1);
        const fy = n === 1 ? 0.5 : iy / (n - 1);
        out.push({ rect: { x: viewer.x + freeX * fx, y: viewer.y + freeY * fy, w, h }, scale });
      }
    }
  }
  return out;
}

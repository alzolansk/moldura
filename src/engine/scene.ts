import type { RawScene } from '../../modules/moldura-camera';
import { type Orientation, relativeTilt } from './orientation';
import { PHOTO_H, type Point, type Rect, area, clamp, union } from './geometry';

export type Scene = {
  size: number;
  heat: Float64Array;
  /** Imagem integral (size+1)x(size+1) para somar o calor de qualquer retângulo rápido. */
  integral: Float64Array;
  max: number;
  mean: number;
  /** Centro de massa do calor, em coordenadas do motor. */
  subject: Point | null;
  /** Caixa do assunto, em coordenadas do motor. */
  box: Rect | null;
  /** 0..1: quão claro é o assunto. Abaixo de MIN_CONFIDENCE o app não sugere frame. */
  confidence: number;
  /** 0..1: quão espelhado é o calor da esquerda para a direita. */
  symmetry: number;
  /** Inclinação do celular em graus, ou null quando ele está deitado. */
  tilt: number | null;
  t: number;
};

export const MIN_CONFIDENCE = 0.25;

const EMPTY = (t: number, tilt: number | null): Scene => ({
  size: 0,
  heat: new Float64Array(0),
  integral: new Float64Array(1),
  max: 0,
  mean: 0,
  subject: null,
  box: null,
  confidence: 0,
  symmetry: 0,
  tilt,
  t,
});

/** Inclinação em relação à posição em que o celular está (em pé ou deitado). */
export function readTilt(raw: Pick<RawScene, 'roll' | 'gz'>, orientation: Orientation = 'portrait'): number | null {
  if (raw.roll == null || Number.isNaN(raw.roll)) return null;
  if (raw.gz != null && Math.abs(raw.gz) > 0.85) return null;
  return relativeTilt(raw.roll, orientation);
}

export function analyzeScene(raw: RawScene, orientation: Orientation = 'portrait'): Scene {
  const tilt = readTilt(raw, orientation);
  const S = raw.heatSize;
  if (!S || !raw.heat || raw.heat.length !== S * S) return EMPTY(raw.t, tilt);

  const heat = Float64Array.from(raw.heat, (v) => (Number.isFinite(v) && v > 0 ? v : 0));
  let max = 0;
  let total = 0;
  for (let i = 0; i < heat.length; i++) {
    total += heat[i];
    if (heat[i] > max) max = heat[i];
  }
  const mean = total / heat.length;
  if (max < 1e-4) return { ...EMPTY(raw.t, tilt), size: S, heat };

  const integral = new Float64Array((S + 1) * (S + 1));
  for (let i = 0; i < S; i++) {
    let rowSum = 0;
    for (let j = 0; j < S; j++) {
      rowSum += heat[i * S + j];
      integral[(i + 1) * (S + 1) + (j + 1)] = integral[i * (S + 1) + (j + 1)] + rowSum;
    }
  }

  // Centro de massa das células quentes.
  const thr = 0.35 * max;
  let wx = 0;
  let wy = 0;
  let ws = 0;
  let minI = S;
  let maxI = -1;
  let minJ = S;
  let maxJ = -1;
  for (let i = 0; i < S; i++) {
    for (let j = 0; j < S; j++) {
      const v = heat[i * S + j];
      if (v > thr) {
        const w = v - thr;
        wx += w * ((j + 0.5) / S);
        wy += w * (((i + 0.5) / S) * PHOTO_H);
        ws += w;
      }
      if (v > 0.5 * max) {
        if (i < minI) minI = i;
        if (i > maxI) maxI = i;
        if (j < minJ) minJ = j;
        if (j > maxJ) maxJ = j;
      }
    }
  }
  const subject = ws > 0 ? { x: wx / ws, y: wy / ws } : null;

  const heatBox: Rect | null =
    maxI >= 0
      ? {
          x: minJ / S,
          y: (minI / S) * PHOTO_H,
          w: (maxJ - minJ + 1) / S,
          h: ((maxI - minI + 1) / S) * PHOTO_H,
        }
      : null;

  // Caixas do Vision: ignorar as que cobrem quase a foto toda.
  let visionBox: Rect | null = null;
  for (const b of raw.boxes ?? []) {
    if (!b || b.length !== 4) continue;
    const r = { x: b[0], y: b[1] * PHOTO_H, w: b[2], h: b[3] * PHOTO_H };
    if (area(r) / PHOTO_H > 0.85) continue;
    visionBox = visionBox ? union(visionBox, r) : r;
  }
  const box = visionBox ?? heatBox;

  // Confiança: um pico bem acima da média indica assunto claro.
  const peak = max / (mean + 1e-6);
  let confidence = clamp((peak - 1.6) / 2.4, 0, 1);
  if (visionBox) confidence = Math.max(confidence, 0.6);
  if (!subject || !box) confidence = 0;

  // Simetria esquerda/direita.
  let diff = 0;
  for (let i = 0; i < S; i++) {
    for (let j = 0; j < S; j++) {
      diff += Math.abs(heat[i * S + j] - heat[i * S + (S - 1 - j)]);
    }
  }
  const symmetry = total > 0 ? clamp(1 - diff / (2 * total), 0, 1) : 0;

  return { size: S, heat, integral, max, mean, subject, box, confidence, symmetry, tilt, t: raw.t };
}

/** Soma do calor dentro de um retângulo do motor (por células inteiras). */
export function heatSum(scene: Scene, r: Rect): { sum: number; count: number } {
  const S = scene.size;
  if (!S) return { sum: 0, count: 0 };
  const j0 = clamp(Math.floor(r.x * S), 0, S);
  const j1 = clamp(Math.ceil((r.x + r.w) * S), 0, S);
  const i0 = clamp(Math.floor((r.y / PHOTO_H) * S), 0, S);
  const i1 = clamp(Math.ceil(((r.y + r.h) / PHOTO_H) * S), 0, S);
  if (j1 <= j0 || i1 <= i0) return { sum: 0, count: 0 };
  const W = S + 1;
  const I = scene.integral;
  const sum = I[i1 * W + j1] - I[i0 * W + j1] - I[i1 * W + j0] + I[i0 * W + j0];
  return { sum, count: (j1 - j0) * (i1 - i0) };
}

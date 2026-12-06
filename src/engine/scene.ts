import type { RawScene } from '../../modules/moldura-camera';
import { type Orientation, relativeTilt } from './orientation';
import { PHOTO_H, type Point, type Rect, area, clamp, intersect, union } from './geometry';

/** Pessoa > animal > objeto. Fonte de luz (neon, letreiro, janela estourada, sol) nunca obriga a manter. */
export type ObjectKind = 'person' | 'animal' | 'object' | 'light';

export type SceneObject = {
  rect: Rect;
  kind: ObjectKind;
  /** Assunto principal: o tipo mais importante da cena, e só os que não são pequenos demais perto do maior. */
  principal: boolean;
};

const KIND_ORDER: ObjectKind[] = ['person', 'animal', 'object', 'light'];

export type Scene = {
  size: number;
  heat: Float64Array;
  /** Imagem integral (size+1)x(size+1) para somar o calor de qualquer retângulo rápido. */
  integral: Float64Array;
  max: number;
  mean: number;
  /** Centro de massa do calor, em coordenadas do motor. */
  subject: Point | null;
  /** Caixa do assunto (todos os objetos juntos), em coordenadas do motor. */
  box: Rect | null;
  /** Objetos da cena, em coordenadas do motor, com tipo e se são o assunto principal. */
  objects: SceneObject[];
  /** Tipo do assunto principal, ou null sem objetos. */
  principalKind: ObjectKind | null;
  /** O celular está parado (giro lento). */
  still: boolean;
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
  objects: [],
  principalKind: null,
  still: true,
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

  const toRect = (b: number[]): Rect | null => {
    if (!b || b.length !== 4) return null;
    const r = { x: b[0], y: b[1] * PHOTO_H, w: b[2], h: b[3] * PHOTO_H };
    return r.w > 0 && r.h > 0 && area(r) / PHOTO_H <= 0.95 ? r : null;
  };
  const people = (raw.people ?? []).map(toRect).filter((r): r is Rect => r !== null);
  const animals = (raw.animals ?? []).map(toRect).filter((r): r is Rect => r !== null);

  // Caixas do Vision: ignorar as que cobrem quase a foto toda e as que não chamam atenção nenhuma.
  const visionObjects: Rect[] = [];
  for (const b of raw.boxes ?? []) {
    const r = toRect(b);
    if (!r || area(r) / PHOTO_H > 0.85) continue;
    if (peakIn(heat, S, r) < VISION_MIN_HEAT * max) continue;
    visionObjects.push(r);
  }
  const salient = visionObjects.length > 0 ? visionObjects : heatBlobs(heat, S, max);

  // Uma caixa saliente em cima de uma pessoa ou animal é a mesma coisa: fica só a pessoa ou o animal.
  const living = [...people, ...animals];
  const sameAsLiving = (r: Rect) =>
    living.some((l) => {
      const i = area(intersect(r, l));
      return i >= 0.5 * area(r) || i >= 0.5 * area(l);
    });
  const bright = raw.bright && raw.bright.length === S * S ? raw.bright : null;
  const objects: SceneObject[] = [
    ...people.map((rect) => ({ rect, kind: 'person' as const, principal: false })),
    ...animals.map((rect) => ({ rect, kind: 'animal' as const, principal: false })),
    ...salient
      .filter((r) => !sameAsLiving(r))
      .map((rect) => ({ rect, kind: (bright && isLightSource(bright, S, rect) ? 'light' : 'object') as ObjectKind, principal: false })),
  ];

  const principalKind = KIND_ORDER.find((k) => objects.some((o) => o.kind === k)) ?? null;
  const biggest = Math.max(0, ...objects.filter((o) => o.kind === principalKind).map((o) => area(o.rect)));
  for (const o of objects) {
    o.principal = o.kind === principalKind && area(o.rect) >= PRINCIPAL_MIN_SHARE * biggest;
  }
  const principal = objects.filter((o) => o.principal).map((o) => o.rect);

  // Assunto: centro de massa das células quentes dentro do assunto principal (ou da cena toda, sem objetos).
  const thr = 0.35 * max;
  const inPrincipal = (x: number, y: number) =>
    principal.length === 0 || principal.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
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
      const x = (j + 0.5) / S;
      const y = ((i + 0.5) / S) * PHOTO_H;
      if (v > thr && inPrincipal(x, y)) {
        const w = v - thr;
        wx += w * x;
        wy += w * y;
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
  const principalBox = principal.length > 0 ? principal.reduce(union) : null;
  let subject: Point | null = ws > 0 ? { x: wx / ws, y: wy / ws } : null;
  if (!subject && principalBox) subject = { x: principalBox.x + principalBox.w / 2, y: principalBox.y + principalBox.h / 2 };

  const heatBox: Rect | null =
    maxI >= 0
      ? {
          x: minJ / S,
          y: (minI / S) * PHOTO_H,
          w: (maxJ - minJ + 1) / S,
          h: ((maxI - minI + 1) / S) * PHOTO_H,
        }
      : null;
  const box = principalBox ?? heatBox;

  // Confiança: um pico bem acima da média indica assunto claro. Pessoa, animal ou caixa do Vision bastam.
  const peak = max / (mean + 1e-6);
  let confidence = clamp((peak - 1.6) / 2.4, 0, 1);
  if (visionObjects.length > 0 || living.length > 0) confidence = Math.max(confidence, 0.6);
  if (!subject || !box) confidence = 0;
  const still = raw.rot == null || !Number.isFinite(raw.rot) || raw.rot < STILL_ROT;

  // Simetria esquerda/direita.
  let diff = 0;
  for (let i = 0; i < S; i++) {
    for (let j = 0; j < S; j++) {
      diff += Math.abs(heat[i * S + j] - heat[i * S + (S - 1 - j)]);
    }
  }
  const symmetry = total > 0 ? clamp(1 - diff / (2 * total), 0, 1) : 0;

  return {
    size: S, heat, integral, max, mean, subject, box, objects, principalKind, still,
    confidence, symmetry, tilt, t: raw.t,
  };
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

/** Objeto do mesmo tipo menor que isto (em fração da área do maior) não é assunto principal. */
const PRINCIPAL_MIN_SHARE = 0.15;
/** Giro (rad/s) abaixo do qual o celular conta como parado. */
export const STILL_ROT = 0.2;
/** Brilho de ponto estourado (maior canal). */
const LIGHT_V = 0.95;
/** Fração das células de um objeto estouradas para ele contar como fonte de luz. */
const LIGHT_SHARE = 0.2;

/** Neon, letreiro, janela estourada, sol: boa parte do objeto no brilho máximo. */
export function isLightSource(bright: number[], S: number, r: Rect): boolean {
  const j0 = Math.max(0, Math.floor(r.x * S));
  const j1 = Math.min(S - 1, Math.ceil((r.x + r.w) * S) - 1);
  const i0 = Math.max(0, Math.floor((r.y / PHOTO_H) * S));
  const i1 = Math.min(S - 1, Math.ceil(((r.y + r.h) / PHOTO_H) * S) - 1);
  let hot = 0;
  let n = 0;
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      n++;
      if (bright[i * S + j] >= LIGHT_V) hot++;
    }
  }
  return n > 0 && hot / n >= LIGHT_SHARE;
}

/** Uma caixa do Vision só conta como objeto se o mapa de atenção tiver pelo menos isto do pico dentro dela. */
const VISION_MIN_HEAT = 0.2;
/** Manchas de calor menores que isto (em fração da maior) não contam como objeto. */
const BLOB_MIN_SHARE = 0.06;
/** Células acima disto (em fração do pico) formam as manchas. */
const BLOB_THRESHOLD = 0.35;

function peakIn(heat: Float64Array, S: number, r: Rect): number {
  const j0 = Math.max(0, Math.floor(r.x * S));
  const j1 = Math.min(S - 1, Math.ceil((r.x + r.w) * S) - 1);
  const i0 = Math.max(0, Math.floor((r.y / PHOTO_H) * S));
  const i1 = Math.min(S - 1, Math.ceil(((r.y + r.h) / PHOTO_H) * S) - 1);
  let best = 0;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) best = Math.max(best, heat[i * S + j]);
  return best;
}

/** Sem caixas do Vision: cada mancha quente separada vira um objeto. */
export function heatBlobs(heat: Float64Array, S: number, max: number): Rect[] {
  const thr = BLOB_THRESHOLD * max;
  const seen = new Uint8Array(S * S);
  const blobs: { rect: Rect; sum: number; cells: number }[] = [];
  for (let start = 0; start < S * S; start++) {
    if (seen[start] || heat[start] <= thr) continue;
    const stack = [start];
    seen[start] = 1;
    let minI = S, maxI = -1, minJ = S, maxJ = -1, sum = 0, cells = 0;
    while (stack.length > 0) {
      const k = stack.pop()!;
      const i = Math.floor(k / S);
      const j = k % S;
      sum += heat[k];
      cells++;
      if (i < minI) minI = i;
      if (i > maxI) maxI = i;
      if (j < minJ) minJ = j;
      if (j > maxJ) maxJ = j;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= S || nj >= S) continue;
        const nk = ni * S + nj;
        if (!seen[nk] && heat[nk] > thr) {
          seen[nk] = 1;
          stack.push(nk);
        }
      }
    }
    blobs.push({
      rect: { x: minJ / S, y: (minI / S) * PHOTO_H, w: (maxJ - minJ + 1) / S, h: ((maxI - minI + 1) / S) * PHOTO_H },
      sum,
      cells,
    });
  }
  const biggest = Math.max(0, ...blobs.map((b) => b.sum));
  return blobs.filter((b) => b.sum >= BLOB_MIN_SHARE * biggest).map((b) => b.rect);
}

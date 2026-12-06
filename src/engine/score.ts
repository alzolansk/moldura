import { type Rect, area, clamp, intersect, shrink } from './geometry';
import { type Scene, heatSum } from './scene';

export type CompositionMode = 'auto' | 'thirds' | 'center';
export type ResolvedMode = 'thirds' | 'center';

export const WEIGHTS = { composition: 0.4, margin: 0.25, size: 0.2, edges: 0.15 };

/** Desconto máximo para candidatos que pedem para chegar perto (escala 0,55): zoom perde contexto e nitidez. */
const EFFORT_PENALTY = 0.15;
/** Desconto por cortar o assunto principal: deixá-lo de fora custa mais do que qualquer ganho de composição. */
export const CUT_PENALTY = 0.6;
/** Desconto por cortar um objeto secundário. Fontes de luz não descontam nada. */
export const CUT_SECONDARY = 0.15;

const ANCHORS: Record<ResolvedMode, [number, number][]> = {
  thirds: [
    [1 / 3, 1 / 3],
    [2 / 3, 1 / 3],
    [1 / 3, 2 / 3],
    [2 / 3, 2 / 3],
  ],
  center: [[0.5, 0.5]],
};

export type ScoreParts = {
  composition: number;
  margin: number;
  size: number;
  edges: number;
};

export type Score = { total: number; parts: ScoreParts };

/** O modo Automático usa Centro quando a cena é simétrica e o assunto está no meio. */
export function resolveMode(mode: CompositionMode, scene: Scene, viewer: Rect): ResolvedMode {
  if (mode !== 'auto') return mode;
  if (!scene.subject) return 'thirds';
  const cx = viewer.x + viewer.w / 2;
  const centered = Math.abs(scene.subject.x - cx) < 0.12 * viewer.w;
  return scene.symmetry > 0.82 && centered ? 'center' : 'thirds';
}

export function scoreRect(rect: Rect, scene: Scene, mode: ResolvedMode, scale = 1): Score {
  const parts: ScoreParts = { composition: 0, margin: 0, size: 0, edges: 0 };
  if (!scene.subject || !scene.box || rect.w <= 0 || rect.h <= 0) return { total: 0, parts };

  // Composição: distância do assunto até o ponto de interesse mais próximo.
  const u = (scene.subject.x - rect.x) / rect.w;
  const v = (scene.subject.y - rect.y) / rect.h;
  if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
    let best = Infinity;
    for (const [ax, ay] of ANCHORS[mode]) {
      best = Math.min(best, Math.hypot(u - ax, v - ay));
    }
    parts.composition = clamp(1 - best / 0.3, 0, 1);
  }

  // Margem: o assunto principal inteiro dentro do frame, com folga. Vale o pior deles.
  const inner = shrink(rect, 0.04 * Math.min(rect.w, rect.h));
  const principal = scene.objects.filter((o) => o.principal).map((o) => o.rect);
  const secondary = scene.objects.filter((o) => !o.principal && o.kind !== 'light').map((o) => o.rect);
  const kept = keptFraction(principal.length > 0 ? principal : [scene.box], inner);
  const keptOther = keptFraction(secondary, inner);
  parts.margin = kept * kept;

  // Tamanho: o assunto ocupando de 15% a 60% do frame.
  const ratio = area(intersect(scene.box, rect)) / area(rect);
  if (ratio < 0.15) parts.size = ratio / 0.15;
  else if (ratio <= 0.6) parts.size = 1;
  else parts.size = clamp(1 - (ratio - 0.6) / 0.4, 0, 1);

  // Bordas: pouco calor encostado nas bordas do frame.
  const band = 0.07 * Math.min(rect.w, rect.h);
  const all = heatSum(scene, rect);
  const inside = heatSum(scene, shrink(rect, band));
  const bandCount = all.count - inside.count;
  if (bandCount > 0 && scene.max > 0) {
    const edgeMean = (all.sum - inside.sum) / bandCount;
    parts.edges = clamp(1 - edgeMean / (0.5 * scene.max), 0, 1);
  } else {
    parts.edges = 1;
  }

  let total =
    WEIGHTS.composition * parts.composition +
    WEIGHTS.margin * parts.margin +
    WEIGHTS.size * parts.size +
    WEIGHTS.edges * parts.edges;
  total -= EFFORT_PENALTY * clamp((1 - scale) / 0.45, 0, 1);
  total -= CUT_PENALTY * (1 - kept) + CUT_SECONDARY * (1 - keptOther);
  return { total: Math.max(0, total), parts };
}

/** Quanto do objeto mais cortado fica dentro do frame (1 = todos inteiros). */
export function keptFraction(objects: Rect[], frame: Rect): number {
  let worst = 1;
  for (const o of objects) {
    const a = area(o);
    if (a <= 0) continue;
    worst = Math.min(worst, area(intersect(o, frame)) / a);
  }
  return worst;
}

/**
 * Coordenadas do motor: a foto em retrato (3:4) tem largura 1 e altura PHOTO_H.
 * Assim um quadrado tem w === h e as distâncias são iguais nos dois eixos.
 * Origem no canto superior esquerdo.
 */
export const PHOTO_H = 4 / 3;

export type Rect = { x: number; y: number; w: number; h: number };
export type Point = { x: number; y: number };

export type AspectKey = '4:3' | '3:2' | '1:1' | '9:16';

/** Largura sobre altura do frame em retrato. */
export const ASPECT_RATIO: Record<AspectKey, number> = {
  '4:3': 3 / 4,
  '3:2': 2 / 3,
  '1:1': 1,
  '9:16': 9 / 16,
};

export const ASPECT_KEYS: AspectKey[] = ['4:3', '3:2', '1:1', '9:16'];

/** Maior retângulo da proporção pedida, centrado na foto: é o "visor" que precisa encaixar no frame. */
export function viewerRect(aspect: AspectKey): Rect {
  const a = ASPECT_RATIO[aspect];
  let w: number;
  let h: number;
  if (a <= 1 / PHOTO_H) {
    h = PHOTO_H;
    w = a * PHOTO_H;
  } else {
    w = 1;
    h = 1 / a;
  }
  return { x: (1 - w) / 2, y: (PHOTO_H - h) / 2, w, h };
}

export function area(r: Rect): number {
  return Math.max(0, r.w) * Math.max(0, r.h);
}

export function intersect(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  return { x, y, w: Math.max(0, x2 - x), h: Math.max(0, y2 - y) };
}

export function union(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const x2 = Math.max(a.x + a.w, b.x + b.w);
  const y2 = Math.max(a.y + a.h, b.y + b.h);
  return { x, y, w: x2 - x, h: y2 - y };
}

export function iou(a: Rect, b: Rect): number {
  const i = area(intersect(a, b));
  const u = area(a) + area(b) - i;
  return u <= 0 ? 0 : i / u;
}

export function shrink(r: Rect, by: number): Rect {
  return { x: r.x + by, y: r.y + by, w: Math.max(0, r.w - 2 * by), h: Math.max(0, r.h - 2 * by) };
}

export function center(r: Rect): Point {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpRect(a: Rect, b: Rect, t: number): Rect {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) };
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Converte um retângulo do motor para [x, y, w, h] normalizado 0..1 na foto, já recortado nas bordas. */
export function toPhotoCrop(r: Rect): [number, number, number, number] {
  const c = intersect(r, { x: 0, y: 0, w: 1, h: PHOTO_H });
  return [c.x, c.y / PHOTO_H, c.w, c.h / PHOTO_H];
}

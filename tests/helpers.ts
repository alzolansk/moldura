import type { RawScene } from '../modules/moldura-camera';

/** Cena sintética: uma mancha gaussiana de calor centrada em (cx, cy), em 0..1 da foto. */
export function blobScene(
  cx: number,
  cy: number,
  opts: { radius?: number; size?: number; t?: number; roll?: number; noise?: number } = {}
): RawScene {
  const size = opts.size ?? 34;
  const r = opts.radius ?? 0.08;
  const heat: number[] = [];
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      const x = (j + 0.5) / size;
      const y = (i + 0.5) / size;
      const d2 = ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
      heat.push(Math.exp(-d2 / 2) + (opts.noise ?? 0.02));
    }
  }
  return { heat, heatSize: size, boxes: [], width: 1440, height: 1920, t: opts.t ?? 0, roll: opts.roll ?? 0, gz: 0 };
}

export function flatScene(t = 0): RawScene {
  const size = 34;
  return { heat: new Array(size * size).fill(0.3), heatSize: size, boxes: [], width: 1440, height: 1920, t, roll: 0, gz: 0 };
}

/** Várias manchas: [cx, cy, raio, força], em 0..1 da foto. */
export function blobsScene(blobs: [number, number, number, number][], t = 0): RawScene {
  const size = 34;
  const heat: number[] = [];
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      const x = (j + 0.5) / size;
      const y = (i + 0.5) / size;
      let v = 0.02;
      for (const [cx, cy, r, k] of blobs) v += k * Math.exp(-(((x - cx) ** 2 + (y - cy) ** 2) / (r * r)) / 2);
      heat.push(v);
    }
  }
  return { heat, heatSize: size, boxes: [], width: 1440, height: 1920, t, roll: 0, gz: 0 };
}

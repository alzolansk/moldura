import { describe, expect, it } from '@jest/globals';

import { FrameTracker, PHOTO_H, type Rect, analyzeScene, heatBlobs, keptFraction } from '../src/engine';
import { blobsScene } from './helpers';

function run(raw: (t: number) => ReturnType<typeof blobsScene>, mode: 'auto' | 'thirds' = 'auto'): Rect {
  const tracker = new FrameTracker();
  let frame: Rect | null = null;
  for (let k = 0; k < 20; k++) frame = tracker.update(analyzeScene(raw(k * 125)), mode, '3:4').frame;
  return frame!;
}

describe('vários assuntos', () => {
  it('separa manchas de calor em objetos', () => {
    const s = analyzeScene(blobsScene([[0.2, 0.3, 0.06, 1], [0.8, 0.7, 0.04, 0.8]]));
    expect(s.objects).toHaveLength(2);
    expect(heatBlobs(s.heat, s.size, s.max)).toHaveLength(2);
  });

  it('não corta o assunto menor (dois cachorros longe um do outro)', () => {
    // Um grande à esquerda e um pequeno à direita, como na foto dos cachorros.
    // O detector de animais do iPhone marca os dois.
    const raw = (t: number) => ({
      ...blobsScene([[0.15, 0.25, 0.07, 1], [0.15, 0.85, 0.035, 0.7]], t),
      animals: [
        [0.06, 0.13, 0.18, 0.24],
        [0.11, 0.79, 0.08, 0.12],
      ],
    });
    const frame = run(raw);
    const s = analyzeScene(raw(0));
    expect(keptFraction(s.objects.map((o) => o.rect), frame)).toBeGreaterThan(0.95);
  });

  it('mantém o barco junto do sol', () => {
    const raw = (t: number) => blobsScene([[0.45, 0.5, 0.05, 1], [0.4, 0.92, 0.02, 0.6]], t);
    const frame = run(raw, 'thirds');
    const s = analyzeScene(raw(0));
    expect(keptFraction(s.objects.map((o) => o.rect), frame)).toBeGreaterThan(0.95);
  });

  it('usa as caixas do Vision quando existem', () => {
    const raw = blobsScene([[0.3, 0.4, 0.06, 1]]);
    raw.boxes = [[0.2, 0.25, 0.2, 0.3], [0.9, 0.9, 0.05, 0.05]];
    const s = analyzeScene(raw);
    // A segunda caixa não tem atenção nenhuma: fica de fora.
    expect(s.objects).toHaveLength(1);
    expect(s.objects[0].rect.y).toBeCloseTo(0.25 * PHOTO_H);
  });
});

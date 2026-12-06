import { describe, expect, it } from '@jest/globals';

import { FrameTracker, PHOTO_H, analyzeScene, computeGuide, iou, viewerRect } from '../src/engine';
import { blobScene, flatScene } from './helpers';
import { formatExposure } from '../src/ui/viewer/ExposureReadout';
import * as z from '../src/ui/viewer/zoomFormat';

describe('analyzeScene', () => {
  it('acha o assunto no centro de massa do calor', () => {
    const s = analyzeScene(blobScene(0.3, 0.6));
    expect(s.subject).not.toBeNull();
    expect(s.subject!.x).toBeCloseTo(0.3, 1);
    expect(s.subject!.y / PHOTO_H).toBeCloseTo(0.6, 1);
    expect(s.confidence).toBeGreaterThan(0.5);
  });

  it('não confia numa cena sem assunto claro', () => {
    expect(analyzeScene(flatScene()).confidence).toBe(0);
  });

  it('ignora a inclinação com o celular deitado', () => {
    const raw = { ...blobScene(0.5, 0.5), roll: 30, gz: -0.95 };
    expect(analyzeScene(raw).tilt).toBeNull();
  });
});

describe('FrameTracker', () => {
  it('sugere um frame que põe o assunto perto de um ponto dos terços', () => {
    const tracker = new FrameTracker();
    const out = tracker.update(analyzeScene(blobScene(0.5, 0.5)), 'thirds', '3:4');
    expect(out.frame).not.toBeNull();
    const f = out.frame!;
    const u = (0.5 - f.x) / f.w;
    const v = (0.5 * PHOTO_H - f.y) / f.h;
    const thirds = [1 / 3, 2 / 3];
    const d = Math.min(...thirds.flatMap((a) => thirds.map((b) => Math.hypot(u - a, v - b))));
    expect(d).toBeLessThan(0.12);
  });

  it('no modo Centro, mantém o assunto no meio do frame', () => {
    const tracker = new FrameTracker();
    const f = tracker.update(analyzeScene(blobScene(0.4, 0.45)), 'center', '3:4').frame!;
    expect((0.4 - f.x) / f.w).toBeCloseTo(0.5, 1);
  });

  it('não sugere frame sem assunto claro', () => {
    const tracker = new FrameTracker();
    expect(tracker.update(analyzeScene(flatScene()), 'auto', '3:4').frame).toBeNull();
  });

  it('o frame acompanha a cena quando o celular se move', () => {
    const tracker = new FrameTracker();
    const a = tracker.update(analyzeScene(blobScene(0.5, 0.5, { t: 0 })), 'thirds', '3:4').frame!;
    let b = a;
    for (let k = 1; k <= 12; k++) {
      b = tracker.update(analyzeScene(blobScene(0.4, 0.5, { t: k * 125 })), 'thirds', '3:4').frame!;
    }
    expect(b.x - a.x).toBeCloseTo(-0.1, 1);
  });

  it('fica estável com tremor pequeno', () => {
    const tracker = new FrameTracker();
    const frames = [];
    for (let k = 0; k < 40; k++) {
      const jitter = (k % 2 === 0 ? 1 : -1) * 0.004;
      frames.push(tracker.update(analyzeScene(blobScene(0.5 + jitter, 0.5, { t: k * 125 })), 'auto', '3:4').frame!);
    }
    const tail = frames.slice(10);
    for (let k = 1; k < tail.length; k++) {
      expect(iou(tail[k], tail[k - 1])).toBeGreaterThan(0.97);
    }
  });
});

describe('computeGuide', () => {
  const viewer = viewerRect('3:4');

  it('encaixa quando o frame coincide com o visor e o celular está nivelado', () => {
    const g = computeGuide(viewer, viewer, 0.5, 'media', true);
    expect(g.fit).toBe(true);
  });

  it('não encaixa com o celular torto', () => {
    const g = computeGuide(viewer, viewer, 5, 'media', true);
    expect(g.fit).toBe(false);
  });

  it('manda mover para a direita quando o frame está à direita', () => {
    const frame = { ...viewer, x: viewer.x + 0.2 };
    expect(computeGuide(frame, viewer, 0, 'media', true).message).toBe('Mova o celular para a direita');
  });

  it('manda aproximar quando o frame é menor que o visor', () => {
    const frame = { x: 0.2, y: 0.2 * PHOTO_H, w: 0.6, h: 0.6 * PHOTO_H };
    expect(computeGuide(frame, viewer, 0, 'media', true).message).toBe('Aproxime');
  });
});

describe('formatZoom', () => {
  it('escreve os atalhos como o app Câmera', () => {
    expect(z.formatZoom(0.5)).toBe(',5×');
    expect(z.formatZoom(1)).toBe('1×');
    expect(z.formatZoom(1.6)).toBe('1,6×');
    expect(z.formatZoomNumber(0.5)).toBe(',5');
    expect(z.formatZoomNumber(2)).toBe('2');
  });

  it('a pílula ativa é a maior lente que não passa do zoom', () => {
    const options = [
      { factor: 1, display: 0.5 },
      { factor: 2, display: 1 },
      { factor: 4, display: 2 },
      { factor: 10, display: 5 },
    ];
    expect(z.activeIndex(options, 1)).toBe(0);
    expect(z.activeIndex(options, 2)).toBe(1);
    expect(z.activeIndex(options, 3.2)).toBe(1);
    expect(z.activeIndex(options, 4)).toBe(2);
    expect(z.activeIndex(options, 30)).toBe(3);
  });
});

describe('formatExposure', () => {
  it('mostra ISO, velocidade e EV', () => {
    expect(formatExposure({ iso: 125.4, duration: 1 / 120, bias: 0 })).toBe('ISO 125   1/120   ±0,0');
    expect(formatExposure({ iso: 800, duration: 0.5, bias: -0.33 })).toBe('ISO 800   0,5″   −0,3');
    expect(formatExposure({ iso: 50, duration: 1 / 4000, bias: 0.7 })).toBe('ISO 50   1/4000   +0,7');
  });
});

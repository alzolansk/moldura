import { describe, expect, it } from '@jest/globals';

import { FLOW, FrameTracker, ShotFlow, analyzeScene, computeGuide, translateLabel } from '../src/engine';
import { blobScene } from './helpers';

function run(flow: ShotFlow, tracker: FrameTracker, cx: number, cy: number, t: number, zoom = 2, r = 0.1) {
  const scene = analyzeScene(blobScene(cx, cy, { t, radius: r }));
  const out = tracker.update(scene, 'thirds', '3:4');
  const guide = computeGuide(out.frame, out.viewer, scene.tilt, 'media', out.confident);
  return flow.update({
    now: t,
    out,
    guide,
    labels: [
      { id: 'outdoor', confidence: 0.9 },
      { id: 'palm_tree', confidence: 0.6 },
    ],
    light: { lum: 0.5, warmth: 0.2 },
    zoom: { zoom, min: 1, max: 10 },
    autoCapture: true,
    tolerance: 'media',
  });
}

describe('ShotFlow', () => {
  it('lê a cena com contagem 3, 2, 1 e mostra o alvo com o nome do assunto', () => {
    const tracker = new FrameTracker();
    const flow = new ShotFlow(tracker);
    expect(run(flow, tracker, 0.5, 0.5, 0).phase).toBe('idle');
    flow.startScan(0);
    const counts = new Set<number>();
    let t = 0;
    let out = run(flow, tracker, 0.5, 0.5, t);
    while (out.phase === 'scanning') {
      if (out.countdown != null) counts.add(out.countdown);
      t += 125;
      out = run(flow, tracker, 0.5, 0.5, t);
    }
    expect([...counts].sort()).toEqual([1, 2, 3]);
    expect(t).toBeGreaterThanOrEqual(FLOW.scanMs);
    expect(['targeting', 'zooming']).toContain(out.phase);
    expect(out.showFrame).toBe(true);
    expect(out.label).toBe('palmeira');
  });

  it('pede zoom quando o alvo está centralizado e menor que o visor', () => {
    const tracker = new FrameTracker();
    const flow = new ShotFlow(tracker);
    flow.startScan(0);
    let t = 0;
    let out = run(flow, tracker, 0.5, 0.5, t);
    let zoomTo: number | undefined;
    // O usuário "move o celular": o assunto vai para onde o alvo pede.
    let cx = 0.5;
    let cy = 0.5;
    for (let k = 0; k < 120 && zoomTo == null; k++) {
      t += 125;
      out = run(flow, tracker, cx, cy, t);
      if (out.zoomTo != null) zoomTo = out.zoomTo;
      if (out.phase === 'targeting' && out.message.startsWith('Mova')) {
        if (out.message.includes('direita')) cx -= 0.01;
        if (out.message.includes('esquerda')) cx += 0.01;
        if (out.message.includes('baixo')) cy -= 0.01;
        if (out.message.includes('cima')) cy += 0.01;
      }
    }
    expect(zoomTo).toBeDefined();
    expect(zoomTo!).toBeGreaterThan(2);
  });

  it('traduz rótulos comuns e mantém os outros legíveis', () => {
    expect(translateLabel('skyscraper')).toBe('arranha-céu');
    expect(translateLabel('hot_air_balloon')).toBe('hot air balloon');
  });
});

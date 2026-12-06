import { describe, expect, it } from '@jest/globals';

import {
  FLOW,
  FrameTracker,
  LabelVote,
  ShotFlow,
  analyzeScene,
  computeGuide,
  keptFraction,
  plural,
} from '../src/engine';
import type { RawScene } from '../modules/moldura-camera';
import { blobsScene } from './helpers';

describe('rótulo: pessoa > animal > objeto', () => {
  it('pessoa com livro vira leitor', () => {
    const v = new LabelVote();
    v.add([{ id: 'book', confidence: 0.9 }, { id: 'adult', confidence: 0.6 }]);
    expect(v.best()).toBe('leitor');
  });

  it('pessoa com celular continua pessoa', () => {
    const v = new LabelVote();
    v.add([{ id: 'cellphone', confidence: 0.9 }]);
    v.addKind('person', 1);
    expect(v.best()).toBe('pessoa');
  });

  it('animal ganha de objeto e vai para o plural', () => {
    const v = new LabelVote();
    v.add([{ id: 'grass', confidence: 0.9 }, { id: 'dog', confidence: 0.5 }]);
    v.addKind('animal', 2);
    expect(v.best()).toBe('cachorros');
  });

  it('sem pessoa nem animal, segue o objeto mais específico', () => {
    const v = new LabelVote();
    v.add([{ id: 'outdoor', confidence: 0.9 }, { id: 'bicycle', confidence: 0.6 }]);
    expect(v.best()).toBe('bicicleta');
    expect(plural('leitor')).toBe('leitores');
  });
});

/** Cena do leitor: pessoa embaixo à esquerda, neon estourado em cima à direita. */
function readerScene(t = 0, rot = 0.05): RawScene {
  const raw = blobsScene([[0.3, 0.7, 0.07, 0.6], [0.85, 0.08, 0.05, 1]], t);
  const S = raw.heatSize;
  const bright: number[] = [];
  for (let i = 0; i < S; i++) {
    for (let j = 0; j < S; j++) {
      const x = (j + 0.5) / S;
      const y = (i + 0.5) / S;
      bright.push(x > 0.77 && y < 0.15 ? 1 : 0.4);
    }
  }
  return {
    ...raw,
    boxes: [[0.78, 0.02, 0.15, 0.12], [0.22, 0.6, 0.16, 0.2]],
    people: [[0.21, 0.58, 0.18, 0.24]],
    bright,
    rot,
  };
}

describe('fonte de luz é distração', () => {
  it('marca o neon como luz e a pessoa como assunto principal', () => {
    const s = analyzeScene(readerScene());
    expect(s.principalKind).toBe('person');
    expect(s.objects.find((o) => o.kind === 'light')).toBeDefined();
    expect(s.objects.filter((o) => o.principal).map((o) => o.kind)).toEqual(['person']);
    // A caixa saliente em cima da pessoa não vira um segundo objeto.
    expect(s.objects.filter((o) => o.kind === 'object')).toHaveLength(0);
  });

  it('o frame pode deixar o neon de fora, mas não a pessoa', () => {
    const tracker = new FrameTracker();
    let frame = null;
    for (let k = 0; k < 20; k++) frame = tracker.update(analyzeScene(readerScene(k * 125)), 'thirds', '3:4').frame;
    const s = analyzeScene(readerScene());
    const person = s.objects.filter((o) => o.kind === 'person').map((o) => o.rect);
    expect(keptFraction(person, frame!)).toBeGreaterThan(0.95);
  });
});

/** Roda o fluxo inteiro (leitura e depois) numa cena fixa. */
function runFlow(make: (t: number) => RawScene, ms: number, autoCapture = true) {
  const tracker = new FrameTracker();
  const flow = new ShotFlow(tracker);
  flow.startScan(0);
  const outs = [];
  for (let t = 0; t <= ms; t += 125) {
    const scene = analyzeScene(make(t));
    const out = tracker.update(scene, 'auto', '3:4');
    const guide = computeGuide(out.frame, out.viewer, scene.tilt, 'media', out.confident);
    outs.push({ t, ...flow.update({ now: t, out, guide, zoom: null, autoCapture, tolerance: 'media', scene }) });
  }
  return outs;
}

describe('validação explícita', () => {
  it('aprova o quadro que já está bom e diz o motivo', () => {
    // Assunto já no terço de cima à esquerda do visor.
    const outs = runFlow((t) => ({ ...blobsScene([[1 / 3, 1 / 3, 0.06, 1]], t), rot: 0.02 }), FLOW.scanMs + 250, false);
    const last = outs[outs.length - 1];
    expect(last.phase).toBe('locked');
    expect(last.message).toBe('Composição boa');
    expect(last.detail).toMatch(/nos terços/);
    expect(last.detail).toMatch(/nível ok/);
  });
});

describe('captura automática com calma', () => {
  const good = (rot: (t: number) => number) => (t: number) => ({
    ...blobsScene([[1 / 3, 1 / 3, 0.06, 1]], t),
    rot: rot(t),
  });

  it('só dispara depois de um segundo travado e parado', () => {
    const outs = runFlow(good(() => 0.02), FLOW.scanMs + 2000);
    const lockedAt = outs.find((o) => o.phase === 'locked')!.t;
    const shot = outs.find((o) => o.capture)!;
    expect(shot.t - lockedAt).toBeGreaterThanOrEqual(FLOW.lockHoldMs);
  });

  it('espera o celular parar de mexer', () => {
    const moving = (t: number) => (t < FLOW.scanMs + 1500 ? 0.6 : 0.02);
    const outs = runFlow(good(moving), FLOW.scanMs + 3500);
    const shot = outs.find((o) => o.capture)!;
    // A última leitura mexendo é 125 ms antes de parar; a captura vem um segundo depois dela.
    expect(shot.t).toBeGreaterThanOrEqual(FLOW.scanMs + 1500 - 125 + FLOW.lockHoldMs);
  });
});

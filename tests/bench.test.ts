import { describe, expect, it } from '@jest/globals';

import type { RawScene } from '../modules/moldura-camera';
import {
  FrameTracker,
  type Orientation,
  ShotFlow,
  analyzeScene,
  computeGuide,
  nextOrientation,
  orientCrop,
  toPhotoCrop,
} from '../src/engine';

/**
 * Benchmark de fotos reais: roda o motor inteiro (leitura, alvo, aprovação) em cada caso de
 * bench/casos.json e confere o resultado esperado. Com BENCH_TABLE=1 (npm run bench) imprime a tabela.
 */

type Esperado = {
  aprova?: boolean;
  mensagem?: string;
  mensagemComeca?: string;
  motivoContem?: string;
  rotulo?: string;
  recorteInteiro?: boolean;
};

type Caso = {
  id: string;
  descricao: string;
  origem: string;
  cena: RawScene & { labels?: { id: string; confidence: number }[] };
  esperado: Esperado;
};

const { casos } = require('../bench/casos.json') as { casos: Caso[] };

export type Resultado = {
  fase: string;
  mensagem: string;
  /** Motivo da aprovação (a primeira linha de baixo depois de travar). */
  motivo: string;
  /** Comentário da luz, que aparece depois do motivo. */
  luz: string;
  rotulo: string | null;
  aprovou: boolean;
  recorte: number[] | null;
  objetos: string;
};

/** Roda 6 s de análises (8 por segundo) com a cena parada, como no iPhone. */
export function rodar(caso: Caso): Resultado {
  const tracker = new FrameTracker();
  const flow = new ShotFlow(tracker);
  let o: Orientation = 'portrait';
  flow.startScan(0);
  let aprovou = false;
  let motivo = '';
  let res: Resultado | null = null;
  for (let t = 0; t <= 6000; t += 125) {
    const raw: RawScene = { ...caso.cena, t };
    o = nextOrientation(o, raw.roll, raw.gz);
    const scene = analyzeScene(raw, o);
    const out = tracker.update(scene, 'auto', '3:4');
    const guide = computeGuide(out.frame, out.viewer, scene.tilt, 'media', out.confident, o);
    const fo = flow.update({
      now: t,
      out,
      guide,
      labels: caso.cena.labels,
      light: caso.cena.light,
      zoom: { zoom: 2, min: 1, max: 10 },
      autoCapture: false,
      tolerance: 'media',
      scene,
    });
    if (fo.phase === 'locked') {
      if (!aprovou) motivo = fo.detail ?? '';
      aprovou = true;
    }
    res = {
      fase: fo.phase,
      mensagem: fo.message,
      motivo,
      luz: aprovou ? (fo.detail ?? '') : '',
      rotulo: fo.label,
      aprovou,
      recorte: out.frame ? orientCrop(toPhotoCrop(out.frame), o).map((v) => +v.toFixed(3)) : null,
      objetos: scene.objects.map((x) => x.kind + (x.principal ? '*' : '')).join(','),
    };
  }
  return res!;
}

function inteiro(r: number[] | null): boolean {
  return !!r && r[0] < 0.02 && r[1] < 0.02 && r[2] > 0.98 && r[3] > 0.98;
}

const resultados: [Caso, Resultado][] = casos.map((c) => [c, rodar(c)]);

if (process.env.BENCH_TABLE) {
  const linhas = resultados.map(([c, r]) =>
    [
      c.id,
      r.aprovou ? 'aprova' : 'sugere',
      r.mensagem,
      r.motivo,
      r.luz,
      r.rotulo ?? '',
      JSON.stringify(r.recorte),
      r.objetos,
    ].join(' | ')
  );
  process.stdout.write(
    `\ncaso | resultado | mensagem | motivo | luz | rótulo | recorte [x,y,w,h] na foto | objetos (* = principal)\n${linhas.join('\n')}\n\n`
  );
}

describe('benchmark de fotos (bench/casos.json)', () => {
  for (const [c, r] of resultados) {
    it(`${c.id}: ${c.descricao}`, () => {
      const e = c.esperado;
      if (e.aprova !== undefined) expect(r.aprovou).toBe(e.aprova);
      if (e.mensagem !== undefined) expect(r.mensagem).toBe(e.mensagem);
      if (e.mensagemComeca !== undefined) expect(r.mensagem.startsWith(e.mensagemComeca)).toBe(true);
      if (e.motivoContem !== undefined) expect(r.motivo).toContain(e.motivoContem);
      if (e.rotulo !== undefined) expect(r.rotulo).toBe(e.rotulo);
      if (e.recorteInteiro !== undefined) expect(inteiro(r.recorte)).toBe(e.recorteInteiro);
    });
  }
});

import { describe, expect, it } from '@jest/globals';

import {
  aspectLabel,
  computeGuide,
  nextOrientation,
  orientCrop,
  readTilt,
  screenToWorld,
  viewerRect,
} from '../src/engine';

describe('nextOrientation', () => {
  it('troca só perto da nova posição e segura entre elas', () => {
    expect(nextOrientation('portrait', 10)).toBe('portrait');
    expect(nextOrientation('portrait', -45)).toBe('portrait');
    expect(nextOrientation('portrait', -75)).toBe('landscapeLeft');
    expect(nextOrientation('landscapeLeft', -40)).toBe('landscapeLeft');
    expect(nextOrientation('landscapeLeft', -20)).toBe('portrait');
    expect(nextOrientation('portrait', 95)).toBe('landscapeRight');
  });

  it('ignora o celular deitado na mesa e de cabeça para baixo', () => {
    expect(nextOrientation('landscapeRight', 0, 0.95)).toBe('landscapeRight');
    expect(nextOrientation('portrait', 175)).toBe('portrait');
  });
});

describe('deitado', () => {
  it('mede o nível em relação à posição atual', () => {
    expect(readTilt({ roll: -88, gz: 0 }, 'landscapeLeft')).toBeCloseTo(2);
    expect(readTilt({ roll: 93, gz: 0 }, 'landscapeRight')).toBeCloseTo(3);
  });

  it('converte direções da tela para o que a pessoa vê', () => {
    // Topo para a esquerda: o alto da tela é a esquerda; a esquerda da tela é o chão.
    const w = (dx: number, dy: number, o: 'landscapeLeft' | 'landscapeRight') => {
      const r = screenToWorld(dx, dy, o);
      return [r.dx + 0, r.dy + 0];
    };
    expect(w(0, -1, 'landscapeLeft')).toEqual([-1, 0]);
    expect(w(-1, 0, 'landscapeLeft')).toEqual([0, 1]);
    // Topo para a direita: o alto da tela é a direita; a direita da tela é o chão.
    expect(w(0, -1, 'landscapeRight')).toEqual([1, 0]);
    expect(w(1, 0, 'landscapeRight')).toEqual([0, 1]);
  });

  it('dá a mensagem certa com o celular deitado', () => {
    const viewer = viewerRect('3:4');
    // Alvo no alto e à esquerda da tela (como na foto da bicicleta).
    const frame = { x: 0, y: 0, w: 0.7, h: 0.7 * viewer.h };
    expect(computeGuide(frame, viewer, 0, 'media', true).message).toBe('Mova o celular para cima e para a esquerda');
    expect(computeGuide(frame, viewer, 0, 'media', true, 'landscapeLeft').message).toBe(
      'Mova o celular para baixo e para a esquerda'
    );
    expect(computeGuide(frame, viewer, 0, 'media', true, 'landscapeRight').message).toBe(
      'Mova o celular para cima e para a direita'
    );
  });

  it('leva o recorte para a foto salva de pé', () => {
    const r = (c: number[]) => c.map((v) => Number(v.toFixed(3)));
    // Canto superior esquerdo da tela.
    expect(r(orientCrop([0, 0, 0.2, 0.3], 'landscapeLeft'))).toEqual([0, 0.8, 0.3, 0.2]);
    expect(r(orientCrop([0, 0, 0.2, 0.3], 'landscapeRight'))).toEqual([0.7, 0, 0.3, 0.2]);
    expect(orientCrop([0.1, 0.2, 0.3, 0.4], 'portrait')).toEqual([0.1, 0.2, 0.3, 0.4]);
    // A foto da bicicleta: alvo (0, 0, .7, .7) na tela vira a parte de baixo à esquerda.
    expect(r(orientCrop([0, 0, 0.7, 0.7], 'landscapeLeft'))).toEqual([0, 0.3, 0.7, 0.7]);
  });

  it('inverte a proporção no rótulo', () => {
    expect(aspectLabel('3:4', 'landscapeLeft')).toBe('4:3');
    expect(aspectLabel('9:16', 'landscapeRight')).toBe('16:9');
    expect(aspectLabel('1:1', 'landscapeRight')).toBe('1:1');
    expect(aspectLabel('4:5', 'portrait')).toBe('4:5');
  });
});

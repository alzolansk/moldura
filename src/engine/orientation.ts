/**
 * Posição do celular na mão. A tela do app fica sempre em retrato (como na Câmera do iPhone):
 * o visor continua igual, e só os textos, os ícones, as direções e a foto salva acompanham o giro.
 *
 * landscapeLeft: topo do celular para a esquerda (botão lateral para cima).
 * landscapeRight: topo do celular para a direita.
 */
export type Orientation = 'portrait' | 'landscapeLeft' | 'landscapeRight';

const ORDER: Orientation[] = ['portrait', 'landscapeLeft', 'landscapeRight'];

/** Roll (graus) de cada posição. O roll vem de atan2(g.x, -g.y). */
export const ORIENTATION_ROLL: Record<Orientation, number> = {
  portrait: 0,
  landscapeLeft: -90,
  landscapeRight: 90,
};

/** Giro (graus, sentido horário) para textos e ícones ficarem de pé. */
export const UI_ROTATION: Record<Orientation, number> = {
  portrait: 0,
  landscapeLeft: 90,
  landscapeRight: -90,
};

/** videoRotationAngle da conexão de foto, para a foto sair de pé. */
export const CAPTURE_ROTATION: Record<Orientation, number> = {
  portrait: 90,
  landscapeLeft: 0,
  landscapeRight: 180,
};

/** Troca de posição só quando o roll chega a menos disto da nova, para não piscar perto de 45°. */
const SNAP_DEG = 30;

export function nextOrientation(prev: Orientation, roll: number | null | undefined, gz?: number | null): Orientation {
  if (roll == null || !Number.isFinite(roll)) return prev;
  // Deitado na mesa ou apontado para o chão: o roll não diz nada.
  if (gz != null && Math.abs(gz) > 0.85) return prev;
  for (const o of ORDER) {
    if (Math.abs(roll - ORIENTATION_ROLL[o]) < SNAP_DEG) return o;
  }
  return prev;
}

export function isLandscape(o: Orientation): boolean {
  return o !== 'portrait';
}

/** Inclinação em relação à posição atual, em graus (-180..180). */
export function relativeTilt(roll: number, o: Orientation): number {
  let d = roll - ORIENTATION_ROLL[o];
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/** Converte um deslocamento na tela (positivo = direita / baixo) para o que a pessoa vê com o celular nesta posição. */
export function screenToWorld(dx: number, dy: number, o: Orientation): { dx: number; dy: number } {
  switch (o) {
    case 'landscapeLeft':
      // O topo da tela vira a esquerda; a esquerda da tela vira o chão.
      return { dx: dy, dy: -dx };
    case 'landscapeRight':
      // O topo da tela vira a direita; a direita da tela vira o chão.
      return { dx: -dy, dy: dx };
    default:
      return { dx, dy };
  }
}

/** Leva um recorte [x, y, w, h] da tela (retrato) para a foto salva de pé nesta posição. */
export function orientCrop(
  crop: [number, number, number, number],
  o: Orientation
): [number, number, number, number] {
  const [x, y, w, h] = crop;
  switch (o) {
    case 'landscapeLeft':
      return [y, 1 - x - w, h, w];
    case 'landscapeRight':
      return [1 - y - h, x, h, w];
    default:
      return crop;
  }
}

/** "3:4" vira "4:3" com o celular deitado. */
export function aspectLabel(aspect: string, o: Orientation): string {
  if (!isLandscape(o)) return aspect;
  const [a, b] = aspect.split(':');
  return a === b ? aspect : `${b}:${a}`;
}

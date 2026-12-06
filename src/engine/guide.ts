import { type Rect, center, iou } from './geometry';

export const LEVEL_LIMIT_DEG = 2;
const MOVE_THRESHOLD = 0.05;

export type Tolerance = 'baixa' | 'media' | 'alta';

/** IoU mínimo entre visor e frame para contar como encaixado. */
export const TOLERANCE_IOU: Record<Tolerance, number> = {
  baixa: 0.85,
  media: 0.9,
  alta: 0.94,
};

export type Guide = {
  fit: boolean;
  overlap: number;
  /** Para onde apontar o celular, em frações do visor (positivo = direita / baixo). */
  dx: number;
  dy: number;
  /** Largura do frame sobre a do visor. */
  scale: number;
  levelOk: boolean;
  message: string;
  showArrow: boolean;
};

export function computeGuide(
  frame: Rect | null,
  viewer: Rect,
  tilt: number | null,
  tolerance: Tolerance,
  confident: boolean
): Guide {
  const levelOk = tilt == null || Math.abs(tilt) < LEVEL_LIMIT_DEG;
  if (!frame) {
    return {
      fit: false,
      overlap: 0,
      dx: 0,
      dy: 0,
      scale: 1,
      levelOk,
      message: !levelOk ? 'Nivele o celular' : confident ? 'Lendo a cena…' : 'Sem assunto claro: use a grade',
      showArrow: false,
    };
  }

  const fc = center(frame);
  const vc = center(viewer);
  const dx = (fc.x - vc.x) / viewer.w;
  const dy = (fc.y - vc.y) / viewer.h;
  const scale = frame.w / viewer.w;
  const overlap = iou(frame, viewer);
  const fit = overlap >= TOLERANCE_IOU[tolerance] && levelOk;

  const dirs: string[] = [];
  if (dy < -MOVE_THRESHOLD) dirs.push('para cima');
  if (dy > MOVE_THRESHOLD) dirs.push('para baixo');
  if (dx > MOVE_THRESHOLD) dirs.push('para a direita');
  if (dx < -MOVE_THRESHOLD) dirs.push('para a esquerda');

  let message: string;
  let showArrow = false;
  if (fit) {
    message = 'Segure firme';
  } else if (dirs.length > 0) {
    message = `Mova o celular ${dirs.join(' e ')}`;
    showArrow = true;
  } else if (scale < 0.93) {
    message = 'Aproxime';
  } else if (scale > 1.07) {
    message = 'Afaste';
  } else if (!levelOk) {
    message = 'Nivele o horizonte';
  } else {
    message = 'Quase lá';
  }

  return { fit, overlap, dx, dy, scale, levelOk, message, showArrow };
}

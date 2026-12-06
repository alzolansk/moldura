import { type Rect } from './geometry';
import { LEVEL_LIMIT_DEG } from './guide';
import type { Scene } from './scene';
import { type ResolvedMode, keptFraction } from './score';

const THIRDS = [
  [1 / 3, 1 / 3],
  [2 / 3, 1 / 3],
  [1 / 3, 2 / 3],
  [2 / 3, 2 / 3],
];

/** Motivo da aprovação em uma linha, por exemplo "leitor nos terços, nível ok". */
export function explainFrame(frame: Rect, scene: Scene, mode: ResolvedMode, label: string | null): string {
  const parts: string[] = [];
  const who = label ?? 'assunto';
  if (scene.subject && frame.w > 0 && frame.h > 0) {
    const u = (scene.subject.x - frame.x) / frame.w;
    const v = (scene.subject.y - frame.y) / frame.h;
    const toThird = Math.min(...THIRDS.map(([x, y]) => Math.hypot(u - x, v - y)));
    const toCenter = Math.hypot(u - 0.5, v - 0.5);
    if (mode === 'center' && toCenter < 0.12) parts.push(`${who} no centro`);
    else if (toThird < 0.12) parts.push(`${who} nos terços`);
    else if (toCenter < 0.12) parts.push(`${who} no centro`);
    else parts.push(`${who} em destaque`);
  }
  const principal = scene.objects.filter((o) => o.principal).map((o) => o.rect);
  if (principal.length >= 2 && keptFraction(principal, frame) > 0.9) parts.push('todos no quadro');
  if (scene.tilt != null && Math.abs(scene.tilt) < LEVEL_LIMIT_DEG) parts.push('nível ok');
  return parts.join(', ');
}

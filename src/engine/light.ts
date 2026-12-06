export type Light = { lum: number; warmth: number };

/** Comentário curto sobre a luz, mostrado quando o frame encaixa. */
export function lightMessage(light: Light | null | undefined): string {
  if (!light) return 'Segure firme';
  if (light.lum < 0.1) return 'Pouca luz, apoie bem o celular';
  if (light.lum < 0.2) return 'Luz baixa, segure bem firme';
  if (light.lum > 0.85) return 'Muita luz, cuidado com o estouro';
  if (light.warmth > 0.1) return 'Luz dourada, aproveite este momento';
  if (light.warmth < -0.08) return 'Luz fria e suave, segure firme';
  return 'Luz boa, segure firme';
}

import type { ZoomOption } from '../../../modules/moldura-camera';

/** ",5" / "1" / "1,6", como o app Câmera em português. */
export function formatZoomNumber(display: number): string {
  if (display < 0.95) return `,${Math.round(display * 10)}`;
  if (Math.abs(display - Math.round(display)) < 0.05) return String(Math.round(display));
  return display.toFixed(1).replace('.', ',');
}

/** ",5×" / "1×" / "1,6×". */
export function formatZoom(display: number): string {
  return `${formatZoomNumber(display)}×`;
}

/** Pílula ativa: a maior lente que não passa do zoom atual (em 1,6× a pílula do 1× mostra "1,6×"). */
export function activeIndex(options: ZoomOption[], zoom: number): number {
  let best = 0;
  for (let i = 1; i < options.length; i++) {
    if (options[i].factor <= zoom * 1.03) best = i;
  }
  return best;
}

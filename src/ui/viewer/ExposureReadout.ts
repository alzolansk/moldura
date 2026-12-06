import type { RawScene } from '../../../modules/moldura-camera';

/** "ISO 125   1/120   ±0,0", como o visor de uma câmera. */
export function formatExposure(e: NonNullable<RawScene['exposure']>): string {
  const iso = `ISO ${Math.round(e.iso)}`;
  const speed =
    e.duration >= 0.5
      ? `${(Math.round(e.duration * 10) / 10).toString().replace('.', ',')}″`
      : `1/${Math.round(1 / e.duration)}`;
  const b = Math.round(e.bias * 10) / 10;
  const ev = b === 0 ? '±0,0' : `${b > 0 ? '+' : '−'}${Math.abs(b).toFixed(1).replace('.', ',')}`;
  return `${iso}   ${speed}   ${ev}`;
}

import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ZoomOption } from '../../modules/moldura-camera';
import { Rotating } from './Rotating';
import { colors } from './theme';

type Props = {
  options: ZoomOption[];
  /** Fator atual do dispositivo. */
  zoom: number;
  /** Fator do dispositivo vezes isto dá o valor mostrado. */
  multiplier: number;
  onChange: (factor: number) => void;
  /** Giro dos números com o celular deitado. */
  deg?: number;
};

/** ",5×" / "1×" / "1,6×", como no app Câmera em português. */
export function formatZoom(display: number): string {
  let text: string;
  if (display < 1) text = `,${Math.round(display * 10)}`;
  else if (Math.abs(display - Math.round(display)) < 0.05) text = String(Math.round(display));
  else text = display.toFixed(1).replace('.', ',');
  return `${text}×`;
}

function nearestIndex(options: ZoomOption[], zoom: number): number {
  let best = 0;
  for (let i = 1; i < options.length; i++) {
    if (Math.abs(Math.log(options[i].factor / zoom)) < Math.abs(Math.log(options[best].factor / zoom))) best = i;
  }
  return best;
}

/** Atalhos de zoom. Quando o zoom automático para entre lentes, o atalho mais próximo mostra o valor real. */
export function ZoomBar({ options, zoom, multiplier, onChange, deg = 0 }: Props) {
  if (options.length < 2) return null;
  const sel = nearestIndex(options, zoom);
  const exact = Math.abs(options[sel].factor - zoom) / options[sel].factor < 0.03;
  return (
    <View style={styles.bar}>
      {options.map((o, i) => {
        const active = i === sel;
        const display = active && !exact ? zoom * multiplier : o.display;
        return (
          <Pressable
            key={o.factor}
            onPress={() => onChange(o.factor)}
            hitSlop={4}
            style={[styles.button, active && styles.buttonActive]}
          >
            <Rotating deg={deg}>
              <Text style={[styles.label, active && styles.labelActive]}>{formatZoom(display)}</Text>
            </Rotating>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  button: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(44,44,46,0.9)',
  },
  buttonActive: { backgroundColor: 'rgba(255,214,10,0.16)' },
  label: { color: 'rgba(255,255,255,0.75)', fontSize: 11, fontWeight: '600' },
  labelActive: { color: colors.yellow, fontWeight: '700' },
});

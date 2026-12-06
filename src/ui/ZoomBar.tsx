import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ZoomOption } from '../../modules/moldura-camera';
import { colors } from './theme';

type Props = {
  options: ZoomOption[];
  zoom: number;
  onChange: (factor: number) => void;
};

/** "0,5" / "1" / "2" e o selecionado com "×", como no app Câmera. */
export function formatZoom(display: number, selected: boolean): string {
  let text: string;
  if (display < 1) text = `,${Math.round(display * 10)}`;
  else if (Math.abs(display - Math.round(display)) < 0.05) text = String(Math.round(display));
  else text = display.toFixed(1).replace('.', ',');
  return selected ? `${text}×` : text;
}

/** O atalho mais próximo do zoom atual fica destacado. */
function selectedIndex(options: ZoomOption[], zoom: number): number {
  let best = 0;
  for (let i = 1; i < options.length; i++) {
    if (Math.abs(options[i].factor - zoom) < Math.abs(options[best].factor - zoom)) best = i;
  }
  return best;
}

export function ZoomBar({ options, zoom, onChange }: Props) {
  if (options.length < 2) return null;
  const sel = selectedIndex(options, zoom);
  return (
    <View style={styles.bar}>
      {options.map((o, i) => {
        const active = i === sel;
        return (
          <Pressable
            key={o.factor}
            onPress={() => onChange(o.factor)}
            hitSlop={4}
            style={[styles.button, active && styles.buttonActive]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{formatZoom(o.display, active)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 4,
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  button: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  buttonActive: { width: 40, height: 40, borderRadius: 20 },
  label: { color: colors.text, fontSize: 12, fontWeight: '700' },
  labelActive: { color: colors.chipActive, fontSize: 13 },
});

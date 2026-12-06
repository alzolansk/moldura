import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { ASPECT_KEYS, ASPECT_RATIO, type AspectKey, type Orientation, UI_ROTATION, aspectLabel, isLandscape } from '../engine';
import { Rotating } from './Rotating';
import { colors, shadow } from './theme';

type Props = {
  aspect: AspectKey;
  grid: boolean;
  onAspect: (a: AspectKey) => void;
  onGrid: (v: boolean) => void;
  orientation?: Orientation;
};

function RatioIcon({ ratio, color, size = 12 }: { ratio: number; color: string; size?: number }) {
  const h = size;
  const w = Math.max(6, size * ratio);
  return <View style={{ width: w, height: h, borderWidth: 1.3, borderColor: color, borderRadius: 2 }} />;
}

/** Botão da proporção no canto do visor, com o menu que abre por cima. */
export function AspectMenu({ aspect, grid, onAspect, onGrid, orientation = 'portrait' }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable onPress={() => setOpen((v) => !v)} hitSlop={10} style={styles.button}>
        <Rotating deg={UI_ROTATION[orientation]} style={styles.buttonInner}>
          <RatioIcon
            ratio={isLandscape(orientation) ? 1 / ASPECT_RATIO[aspect] : ASPECT_RATIO[aspect]}
            color={colors.text}
            size={13}
          />
          <Text style={styles.buttonText}>{aspectLabel(aspect, orientation)}</Text>
        </Rotating>
      </Pressable>
      {open && (
        <View style={styles.panel}>
          <Text style={styles.heading}>Proporção</Text>
          {ASPECT_KEYS.map((k) => {
            const active = k === aspect;
            return (
              <Pressable
                key={k}
                onPress={() => {
                  onAspect(k);
                  setOpen(false);
                }}
                style={[styles.row, active && styles.rowActive]}
              >
                <RatioIcon ratio={ASPECT_RATIO[k]} color={colors.text} />
                <Text style={styles.rowText}>{k}</Text>
                {active && <Text style={styles.check}>✓</Text>}
              </Pressable>
            );
          })}
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={[styles.rowText, { color: colors.yellow }]}>#</Text>
            <Text style={styles.rowText}>Grade</Text>
            <Switch
              value={grid}
              onValueChange={onGrid}
              trackColor={{ true: colors.yellow, false: 'rgba(120,120,128,0.32)' }}
              style={styles.switch}
            />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { paddingVertical: 4, paddingHorizontal: 2 },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  buttonText: { color: colors.text, fontSize: 13, fontWeight: '600', ...shadow },
  panel: {
    position: 'absolute',
    top: 30,
    left: 0,
    width: 172,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: colors.panel,
  },
  heading: { color: colors.muted, fontSize: 11, paddingHorizontal: 14, paddingBottom: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginHorizontal: 6,
    borderRadius: 8,
  },
  rowActive: { backgroundColor: 'rgba(255,255,255,0.08)' },
  rowText: { color: colors.text, fontSize: 14, flex: 0 },
  check: { color: colors.yellow, fontSize: 14, marginLeft: 'auto' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.15)', marginVertical: 6 },
  switch: { marginLeft: 'auto', transform: [{ scale: 0.75 }] },
});

import { useEffect, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';

import type { CompositionMode } from '../../engine';
import { motionTo } from '../kit/motion';
import { colors } from '../theme';

export const MODES: { value: CompositionMode; label: string; spoken: string }[] = [
  { value: 'auto', label: 'AUTOMÁTICO', spoken: 'Automático' },
  { value: 'thirds', label: 'TERÇOS', spoken: 'Terços' },
  { value: 'center', label: 'CENTRO', spoken: 'Centro' },
];

type Props = { mode: CompositionMode; onChange: (m: CompositionMode) => void; width: number };

/** Seletor de composição embaixo do obturador. O modo ativo fica no centro, em amarelo. */
export function ModeSelector({ mode, onChange, width }: Props) {
  const reduce = useReducedMotion();
  const [boxes, setBoxes] = useState<Record<string, { x: number; w: number }>>({});
  const shift = useSharedValue(0);
  const ready = MODES.every((m) => boxes[m.value]);

  useEffect(() => {
    const b = boxes[mode];
    if (!b) return;
    const to = width / 2 - (b.x + b.w / 2);
    shift.set(ready && shift.get() !== 0 ? motionTo(to, reduce) : to);
  }, [mode, boxes, width, ready, reduce, shift]);

  const row = useAnimatedStyle(() => ({ transform: [{ translateX: shift.get() }] }));

  const onLayout = (value: string) => (e: LayoutChangeEvent) => {
    const { x, width: w } = e.nativeEvent.layout;
    setBoxes((prev) => (prev[value]?.x === x && prev[value]?.w === w ? prev : { ...prev, [value]: { x, w } }));
  };

  return (
    <View style={[styles.clip, { width }]} accessibilityRole="tablist">
      <Animated.View style={[styles.row, row, { opacity: ready ? 1 : 0 }]}>
        {MODES.map((m) => {
          const active = m.value === mode;
          return (
            <Pressable
              key={m.value}
              onLayout={onLayout(m.value)}
              onPress={() => onChange(m.value)}
              hitSlop={{ top: 10, bottom: 10 }}
              style={styles.item}
              accessibilityRole="tab"
              accessibilityLabel={`Composição ${m.spoken}`}
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.text, active && styles.active]}>{m.label}</Text>
            </Pressable>
          );
        })}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { height: 30, overflow: 'hidden', justifyContent: 'center' },
  row: { position: 'absolute', left: 0, flexDirection: 'row', alignItems: 'center' },
  item: { paddingHorizontal: 11, paddingVertical: 6 },
  text: { color: colors.text, fontSize: 13, fontWeight: '600', letterSpacing: 0.6 },
  active: { color: colors.yellow },
});

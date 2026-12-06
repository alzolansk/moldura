import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { type Rect, lerpRect } from '../engine';
import { colors, shadow } from './theme';

type Props = {
  frame: Rect | null;
  label: string | null;
  unit: number;
};

/** Alvo amarelo com o nome do assunto embaixo. Interpola a cada quadro de tela para deslizar. */
export function FrameOverlay({ frame, label, unit }: Props) {
  const target = useRef<Rect | null>(frame);
  target.current = frame;
  const [current, setCurrent] = useState<Rect | null>(frame);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setCurrent((prev) => {
        const t = target.current;
        if (!t) return null;
        if (!prev) return t;
        const next = lerpRect(prev, t, 0.3);
        const moved =
          Math.abs(next.x - prev.x) + Math.abs(next.y - prev.y) + Math.abs(next.w - prev.w) + Math.abs(next.h - prev.h);
        return moved < 0.0005 ? prev : next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (!current) return null;
  const left = current.x * unit;
  const top = current.y * unit;
  const width = current.w * unit;
  const height = current.h * unit;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[styles.frame, { left, top, width, height }]} />
      {label ? (
        <Text numberOfLines={1} style={[styles.label, { left: left - 40, width: width + 80, top: top + height + 6 }]}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    borderRadius: 6,
    borderWidth: 2.5,
    borderColor: colors.frame,
  },
  label: {
    position: 'absolute',
    textAlign: 'center',
    color: colors.yellow,
    fontSize: 12,
    fontWeight: '600',
    ...shadow,
  },
});

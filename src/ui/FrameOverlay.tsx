import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { type Point, type Rect, lerpRect } from '../engine';
import { colors } from './theme';

type Props = {
  frame: Rect | null;
  subject: Point | null;
  unit: number;
  fit: boolean;
  locked: boolean;
};

/** Desenha o frame sugerido e interpola a posição a cada quadro de tela para ele deslizar. */
export function FrameOverlay({ frame, subject, unit, fit, locked }: Props) {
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

  const color = fit ? colors.fit : colors.frame;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {subject && (
        <View
          style={[
            styles.dot,
            { left: subject.x * unit - 4, top: subject.y * unit - 4, backgroundColor: fit ? colors.fit : colors.chipActive },
          ]}
        />
      )}
      {current && (
        <View
          style={[
            styles.frame,
            {
              left: current.x * unit,
              top: current.y * unit,
              width: current.w * unit,
              height: current.h * unit,
              borderColor: color,
              borderStyle: fit ? 'solid' : 'dashed',
              borderWidth: fit ? 3 : 2,
            },
          ]}
        >
          {locked && <Text style={styles.lock}>🔒</Text>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    borderRadius: 6,
  },
  dot: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    opacity: 0.85,
  },
  lock: {
    position: 'absolute',
    top: 6,
    left: 6,
    fontSize: 16,
  },
});

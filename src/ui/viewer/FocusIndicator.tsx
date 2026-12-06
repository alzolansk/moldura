import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Icon } from '../kit/Icon';
import { SPRING } from '../kit/motion';
import { colors } from '../theme';

export type FocusPoint = {
  /** Ponto em pontos, dentro do visor. */
  x: number;
  y: number;
  /** Muda a cada toque, para a animação recomeçar. */
  key: number;
  /** TRAVA AE/AF. */
  locked: boolean;
};

const SIZE = 74;
/** Quanto o sol anda por EV. */
export const SUN_PX_PER_EV = 34;
export const EV_LIMIT = 2;

type Props = {
  point: FocusPoint;
  /** Compensação de exposição em EV, arrastada no visor. */
  bias: SharedValue<number>;
  /** 1 enquanto o dedo arrasta a exposição. */
  dragging: SharedValue<number>;
  bounds: { w: number; h: number };
};

/** Quadrado amarelo do foco que encolhe com spring, com o sol da exposição ao lado. */
export function FocusIndicator({ point, bias, dragging, bounds }: Props) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!reduce) {
      scale.set(1.45);
      scale.set(withSpring(1, SPRING));
    }
    const appear = withTiming(1, { duration: reduce ? 150 : 0 });
    // Sem trava, o quadrado esmaece como no app Câmera; travado, fica aceso.
    opacity.set(point.locked ? appear : withSequence(appear, withDelay(1400, withTiming(0.45, { duration: 400 }))));
  }, [point.key, point.locked, reduce, scale, opacity]);

  const box = useAnimatedStyle(() => ({
    opacity: Math.max(opacity.get(), dragging.get()),
    transform: [{ scale: scale.get() }],
  }));
  const sun = useAnimatedStyle(() => ({
    transform: [{ translateY: -bias.get() * SUN_PX_PER_EV }],
  }));
  const track = useAnimatedStyle(() => ({ opacity: withTiming(dragging.get() ? 1 : 0, { duration: 150 }) }));

  // O sol fica à direita, ou à esquerda quando o quadrado encosta na borda.
  const sunRight = point.x + SIZE / 2 + 34 < bounds.w;
  const left = Math.min(Math.max(point.x - SIZE / 2, 2), bounds.w - SIZE - 2);
  const top = Math.min(Math.max(point.y - SIZE / 2, 2), bounds.h - SIZE - 2);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.wrap, { left, top }, box]}>
        <View style={styles.square} />
        <View style={[styles.side, sunRight ? { left: SIZE + 6 } : { right: SIZE + 6 }]}>
          <Animated.View style={[styles.track, track]} />
          <Animated.View style={sun}>
            <Icon name="sun" size={20} color={colors.yellow} />
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

/** Selo amarelo no topo do visor enquanto foco e exposição estão travados. */
export function LockBadge() {
  return (
    <View style={styles.badge} accessible accessibilityLabel="Trava de exposição e foco ativa">
      <Text style={styles.badgeText}>TRAVA AE/AF</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', width: SIZE, height: SIZE },
  square: { width: SIZE, height: SIZE, borderWidth: 1, borderColor: colors.yellow },
  side: {
    position: 'absolute',
    top: -30,
    width: 20,
    height: SIZE + 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,214,10,0.7)' },
  badge: {
    alignSelf: 'center',
    backgroundColor: colors.yellow,
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { color: '#000', fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
});

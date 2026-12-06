import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Glass } from '../kit/Glass';
import { SPRING_FAST } from '../kit/motion';
import { colors } from '../theme';

const SIZE = 78;
const INNER = 64;

/** Obturador: círculo branco num anel de vidro fino. O anel fica verde quando o frame encaixa. */
export function Shutter({ onPress, fit, disabled }: { onPress: () => void; fit: boolean; disabled?: boolean }) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const ring = useSharedValue(0);

  useEffect(() => {
    ring.set(withTiming(fit ? 1 : 0, { duration: 260 }));
  }, [fit, ring]);

  const inner = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ scale: scale.get() }] }));
  const ringStyle = useAnimatedStyle(() => ({ opacity: ring.get() }));

  const press = (down: boolean) => {
    if (reduce) opacity.set(withTiming(down ? 0.75 : 1, { duration: 90 }));
    else scale.set(withSpring(down ? 0.9 : 1, SPRING_FAST));
  };

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => press(true)}
      onPressOut={() => press(false)}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel="Tirar foto"
      accessibilityState={{ disabled }}
    >
      <Glass radius={SIZE / 2} style={styles.ring}>
        <Animated.View style={[styles.inner, inner]} />
      </Glass>
      <Animated.View pointerEvents="none" style={[styles.fitRing, ringStyle]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ring: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  inner: { width: INNER, height: INNER, borderRadius: INNER / 2, backgroundColor: colors.text },
  fitRing: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 2,
    borderColor: colors.green,
  },
});

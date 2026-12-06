import { StyleSheet, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { LEVEL_LIMIT_DEG } from '../../engine';
import { haptic } from '../kit/haptics';
import { colors } from '../theme';

type Props = {
  /** Inclinação em graus; NaN quando o iPhone não sabe. */
  tilt: SharedValue<number>;
  /** Ajuste Nível ligado. */
  enabled: boolean;
  width: number;
};

/** Além disso o celular está inclinado de propósito, e a linha some. */
const SHOW_LIMIT = 25;

/** Linha fina com ponto central. Fica verde quando nivela, com um toque háptico nessa hora. */
export function LevelLine({ tilt, enabled, width }: Props) {
  const level = useDerivedValue(() => {
    const t = tilt.get();
    return !Number.isNaN(t) && Math.abs(t) < LEVEL_LIMIT_DEG ? 1 : 0;
  });

  useAnimatedReaction(
    () => level.get(),
    (now, prev) => {
      if (enabled && prev === 0 && now === 1) scheduleOnRN(haptic.light);
    },
    [enabled]
  );

  const line = useAnimatedStyle(() => {
    const t = tilt.get();
    const show = enabled && !Number.isNaN(t) && Math.abs(t) <= SHOW_LIMIT;
    return {
      opacity: withTiming(show ? 1 : 0, { duration: 200 }),
      transform: [{ rotate: `${-(Number.isNaN(t) ? 0 : t)}deg` }],
    };
  });
  const tint = useAnimatedStyle(() => ({
    backgroundColor: withTiming(level.get() ? colors.green : 'rgba(255,255,255,0.85)', { duration: 220 }),
  }));

  const seg = (width - 22) / 2;
  return (
    <View pointerEvents="none" style={styles.center}>
      <Animated.View style={[styles.row, line]}>
        <Animated.View style={[styles.seg, { width: seg }, tint]} />
        <Animated.View style={[styles.dot, tint]} />
        <Animated.View style={[styles.seg, { width: seg }, tint]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  seg: { height: 1 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});

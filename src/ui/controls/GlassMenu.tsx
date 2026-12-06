import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Glass } from '../kit/Glass';
import { Icon, type IconName } from '../kit/Icon';
import { SPRING } from '../kit/motion';
import { Rotating } from '../Rotating';
import { colors } from '../theme';

export type MenuTile = {
  key: string;
  label: string;
  icon: IconName;
  /** Ligado (amarelo). undefined = botão de ação. */
  on?: boolean;
  /** Indisponível neste iPhone; o toque explica por quê. */
  unavailable?: boolean;
  hint?: string;
  onPress: () => void;
};

type Props = { open: boolean; onClose: () => void; tiles: MenuTile[]; bottomInset: number; deg: number };

const TRAVEL = 340;

/** Menu de vidro que sobe de baixo, com uma grade de botões grandes e o rótulo embaixo de cada um. */
export function GlassMenu({ open, onClose, tiles, bottomInset, deg }: Props) {
  const reduce = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(reduce ? withTiming(open ? 1 : 0, { duration: 180 }) : withSpring(open ? 1 : 0, SPRING));
  }, [open, reduce, progress]);

  const scrim = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, progress.get())) }));
  const panel = useAnimatedStyle(() => ({
    opacity: reduce ? progress.get() : Math.min(1, progress.get() * 3),
    transform: [{ translateY: reduce ? 0 : (1 - progress.get()) * TRAVEL }],
  }));

  return (
    <View pointerEvents={open ? 'auto' : 'none'} style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrim]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fechar controles"
        />
      </Animated.View>
      <Animated.View
        style={[styles.panelWrap, { bottom: bottomInset + 8 }, panel]}
        accessibilityViewIsModal={open}
        importantForAccessibility={open ? 'yes' : 'no-hide-descendants'}
      >
        <Glass radius={34} style={styles.panel}>
          <View style={styles.grabber} />
          <View style={styles.grid}>
            {tiles.map((t) => (
              <Pressable
                key={t.key}
                onPress={t.onPress}
                style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
                accessibilityRole={t.on === undefined ? 'button' : 'switch'}
                accessibilityLabel={t.label}
                accessibilityHint={t.hint}
                accessibilityState={
                  t.on === undefined ? { disabled: t.unavailable } : { checked: t.on, disabled: t.unavailable }
                }
              >
                <View style={[styles.circle, t.on && styles.circleOn, t.unavailable && styles.unavailable]}>
                  <Rotating deg={deg}>
                    <Icon name={t.icon} size={24} color={t.on ? '#000' : colors.text} />
                  </Rotating>
                </View>
                <Text numberOfLines={1} style={styles.label}>
                  {t.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Glass>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: colors.scrim },
  panelWrap: { position: 'absolute', left: 8, right: 8 },
  panel: { paddingTop: 10, paddingBottom: 22, paddingHorizontal: 12 },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.3)',
    marginBottom: 14,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 },
  tile: { width: '33.33%', alignItems: 'center', gap: 8 },
  circle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  circleOn: { backgroundColor: colors.yellow },
  unavailable: { opacity: 0.4 },
  label: { color: colors.text, fontSize: 12, fontWeight: '500' },
  pressed: { opacity: 0.6 },
});

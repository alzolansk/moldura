import { useEffect } from 'react';
import { Image, Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Glass } from '../kit/Glass';
import { Icon } from '../kit/Icon';
import { SPRING } from '../kit/motion';
import { Rotating } from '../Rotating';
import { colors } from '../theme';

const SIZE = 48;

/** Miniatura redonda da última foto. Cada foto nova entra crescendo de 0,6 para 1. */
export function Thumbnail({ uri, onPress, deg }: { uri: string | null; onPress: () => void; deg: number }) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!uri) return;
    if (reduce) {
      opacity.set(0);
      opacity.set(withTiming(1, { duration: 200 }));
    } else {
      scale.set(0.6);
      scale.set(withSpring(1, SPRING));
    }
  }, [uri, reduce, scale, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ scale: scale.get() }] }));

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={uri ? 'Abrir a última foto no Fotos' : 'Abrir o Fotos'}
    >
      <Glass radius={SIZE / 2} style={styles.box}>
        {uri ? (
          <Animated.View style={[styles.fill, style]}>
            <Rotating deg={deg} style={styles.fill}>
              <Image source={{ uri }} style={styles.fill} />
            </Rotating>
          </Animated.View>
        ) : (
          <Icon name="photos" size={18} color={colors.secondary} />
        )}
      </Glass>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  fill: { width: SIZE, height: SIZE, borderRadius: SIZE / 2, overflow: 'hidden' },
});

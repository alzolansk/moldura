import { type ReactNode, useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { SPRING } from './kit/motion';

type Props = {
  /** Giro em graus, sentido horário. */
  deg: number;
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
  children: ReactNode;
};

/**
 * Gira o conteúdo no lugar quando o iPhone vira, como os ícones da Câmera: o layout fica parado.
 * Com Reduzir Movimento, troca o giro por um fade.
 */
export function Rotating({ deg, style, pointerEvents, children }: Props) {
  const reduce = useReducedMotion();
  const rotation = useSharedValue(deg);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduce) {
      opacity.set(withSequence(withTiming(0, { duration: 90 }), withTiming(1, { duration: 120 })));
      rotation.set(withSequence(withTiming(rotation.get(), { duration: 90 }), withTiming(deg, { duration: 0 })));
    } else {
      rotation.set(withSpring(deg, SPRING));
    }
  }, [deg, reduce, rotation, opacity]);

  const animated = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ rotate: `${rotation.get()}deg` }],
  }));

  return (
    <Animated.View pointerEvents={pointerEvents} style={[style, animated]}>
      {children}
    </Animated.View>
  );
}

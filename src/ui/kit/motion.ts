import { type WithSpringConfig, type WithTimingConfig, withSpring, withTiming } from 'react-native-reanimated';

/** Springs bem amortecidos: chegam sem quicar. */
export const SPRING: WithSpringConfig = { damping: 26, stiffness: 320, mass: 1 };
/** Mais rápido, para toques (obturador, pílulas). */
export const SPRING_FAST: WithSpringConfig = { damping: 22, stiffness: 520, mass: 0.7 };
/** Com Reduzir Movimento, troca o spring por um fade curto. */
export const FADE: WithTimingConfig = { duration: 180 };

/** Spring, ou timing curto com Reduzir Movimento. Roda na UI thread. */
export function motionTo(to: number, reduce: boolean, config: WithSpringConfig = SPRING) {
  'worklet';
  return reduce ? withTiming(to, FADE) : withSpring(to, config);
}

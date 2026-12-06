import { type ReactNode, useEffect, useRef } from 'react';
import { Animated, type StyleProp, type ViewStyle } from 'react-native';

type Props = {
  /** Giro em graus, sentido horário. */
  deg: number;
  style?: StyleProp<ViewStyle>;
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
  children: ReactNode;
};

/** Gira o conteúdo no lugar, com animação curta, como os ícones da Câmera do iPhone. */
export function Rotating({ deg, style, pointerEvents, children }: Props) {
  const value = useRef(new Animated.Value(deg)).current;
  useEffect(() => {
    Animated.timing(value, { toValue: deg, duration: 260, useNativeDriver: true }).start();
  }, [deg, value]);
  const rotate = value.interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] });
  return (
    <Animated.View pointerEvents={pointerEvents} style={[style, { transform: [{ rotate }] }]}>
      {children}
    </Animated.View>
  );
}

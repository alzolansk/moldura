import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';

import { colors } from '../theme';

const LIQUID = isLiquidGlassAvailable();

type Props = {
  radius: number;
  style?: StyleProp<ViewStyle>;
  /** Vidro que reage ao toque (só Liquid Glass). */
  interactive?: boolean;
  /** Vidro mais transparente, para ficar por cima do visor sem pesar. */
  clear?: boolean;
  children?: ReactNode;
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
};

/** Vidro do sistema: Liquid Glass no iOS 26+, blur escuro antes disso e no preview. */
export function Glass({ radius, style, interactive, clear, children, pointerEvents }: Props) {
  if (LIQUID) {
    return (
      <GlassView
        pointerEvents={pointerEvents}
        glassEffectStyle={clear ? 'clear' : 'regular'}
        colorScheme="dark"
        isInteractive={interactive}
        style={[{ borderRadius: radius, overflow: 'hidden' }, style]}
      >
        {children}
      </GlassView>
    );
  }
  return (
    <BlurView
      pointerEvents={pointerEvents}
      tint="dark"
      intensity={clear ? 28 : 50}
      style={[
        {
          borderRadius: radius,
          overflow: 'hidden',
          backgroundColor: clear ? 'rgba(30,30,32,0.22)' : colors.glassTint,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.glassBorder,
        },
        style,
      ]}
    >
      {children}
    </BlurView>
  );
}

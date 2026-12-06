import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import type { FlashMode } from '../../../modules/moldura-camera';
import { ASPECT_KEYS, type AspectKey, type Orientation, aspectLabel } from '../../engine';
import { Glass } from '../kit/Glass';
import { Icon, type IconName } from '../kit/Icon';
import { Rotating } from '../Rotating';
import { colors, tabular } from '../theme';

type Props = {
  aspect: AspectKey;
  onAspect: (a: AspectKey) => void;
  flash: FlashMode;
  hasFlash: boolean;
  onFlash: (f: FlashMode) => void;
  autoCapture: boolean;
  onAutoCapture: (v: boolean) => void;
  menuOpen: boolean;
  onMenu: () => void;
  orientation: Orientation;
  deg: number;
};

const FLASH_NEXT: Record<FlashMode, FlashMode> = { off: 'auto', auto: 'on', on: 'off' };
const FLASH_ICON: Record<FlashMode, IconName> = { off: 'flashOff', auto: 'flashAuto', on: 'flashOn' };
const FLASH_LABEL: Record<FlashMode, string> = { off: 'desligado', auto: 'automático', on: 'ligado' };

function IconButton({
  icon,
  active,
  label,
  onPress,
  deg,
  disabled,
}: {
  icon: IconName;
  active?: boolean;
  label: string;
  onPress: () => void;
  deg: number;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [styles.iconButton, pressed && styles.pressed, disabled && styles.disabled]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: active }}
    >
      <Rotating deg={deg}>
        <Icon name={icon} size={19} color={active ? colors.yellow : colors.text} />
      </Rotating>
    </Pressable>
  );
}

/** Barra de cima: proporção, flash e captura automática no centro; o botão de controles à direita. */
export function TopBar(p: Props) {
  const [picking, setPicking] = useState(false);
  return (
    <View style={styles.bar}>
      <View style={styles.side} />
      <Glass radius={20} style={styles.group}>
        {picking ? (
          <Animated.View
            key="aspects"
            entering={FadeIn.duration(160)}
            exiting={FadeOut.duration(120)}
            style={styles.row}
          >
            {ASPECT_KEYS.map((k) => {
              const active = k === p.aspect;
              return (
                <Pressable
                  key={k}
                  onPress={() => {
                    p.onAspect(k);
                    setPicking(false);
                  }}
                  hitSlop={4}
                  style={styles.aspectOption}
                  accessibilityRole="button"
                  accessibilityLabel={`Proporção ${k.replace(':', ' por ')}`}
                  accessibilityState={{ selected: active }}
                >
                  <Rotating deg={p.deg}>
                    <Text style={[styles.aspectText, active && styles.active]}>{aspectLabel(k, p.orientation)}</Text>
                  </Rotating>
                </Pressable>
              );
            })}
          </Animated.View>
        ) : (
          <Animated.View key="main" entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.row}>
            <IconButton
              icon={FLASH_ICON[p.flash]}
              active={p.flash !== 'off'}
              label={p.hasFlash ? `Flash ${FLASH_LABEL[p.flash]}` : 'Flash indisponível'}
              disabled={!p.hasFlash}
              onPress={() => p.onFlash(FLASH_NEXT[p.flash])}
              deg={p.deg}
            />
            <Pressable
              onPress={() => setPicking(true)}
              hitSlop={6}
              style={({ pressed }) => [styles.aspectPill, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={`Proporção ${p.aspect.replace(':', ' por ')}. Toque para trocar`}
            >
              <Rotating deg={p.deg}>
                <Text style={styles.aspectText}>{aspectLabel(p.aspect, p.orientation)}</Text>
              </Rotating>
            </Pressable>
            <IconButton
              icon={p.autoCapture ? 'autoCaptureOn' : 'autoCapture'}
              active={p.autoCapture}
              label={p.autoCapture ? 'Captura automática ligada' : 'Captura automática desligada'}
              onPress={() => p.onAutoCapture(!p.autoCapture)}
              deg={p.deg}
            />
          </Animated.View>
        )}
      </Glass>
      <View style={[styles.side, styles.right]}>
        <Pressable
          onPress={p.onMenu}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Controles"
          accessibilityState={{ expanded: p.menuOpen }}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Glass radius={18} style={styles.round}>
            <Rotating deg={p.deg}>
              <Icon name="controls" size={18} color={p.menuOpen ? colors.yellow : colors.text} />
            </Rotating>
          </Glass>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: '100%' },
  side: { flex: 1 },
  right: { alignItems: 'flex-end' },
  group: { height: 40 },
  row: { flexDirection: 'row', alignItems: 'center', height: 40, paddingHorizontal: 6, gap: 2 },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  aspectPill: { height: 40, minWidth: 48, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  aspectOption: { height: 40, minWidth: 46, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  aspectText: { color: colors.text, fontSize: 14, fontWeight: '600', ...tabular },
  active: { color: colors.yellow },
  round: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.35 },
});

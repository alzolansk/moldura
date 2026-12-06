import { SymbolView } from 'expo-symbols';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

import { colors } from '../theme';

/**
 * Ícones do app. No iPhone são SF Symbols; no preview do navegador (onde não há SF Symbols)
 * aparece o Material Symbol equivalente, só para os prints.
 */
const ICONS = {
  flashOff: ['bolt.slash.fill', 'flash_off'],
  flashOn: ['bolt.fill', 'flash_on'],
  flashAuto: ['bolt.badge.automatic.fill', 'flash_auto'],
  autoCapture: ['a.circle', 'motion_photos_auto'],
  autoCaptureOn: ['a.circle.fill', 'motion_photos_auto'],
  controls: ['slider.horizontal.3', 'tune'],
  grid: ['square.grid.3x3', 'grid_on'],
  level: ['level', 'straighten'],
  haptics: ['iphone.radiowaves.left.and.right', 'vibration'],
  soundOn: ['speaker.wave.2.fill', 'volume_up'],
  soundOff: ['speaker.slash.fill', 'volume_off'],
  settings: ['gearshape', 'settings'],
  read: ['sparkles', 'auto_awesome'],
  reread: ['arrow.clockwise', 'refresh'],
  cancel: ['xmark', 'close'],
  good: ['checkmark.circle.fill', 'check_circle'],
  sun: ['sun.max.fill', 'light_mode'],
  lock: ['lock.fill', 'lock'],
  crop: ['crop', 'crop'],
  photo: ['photo', 'image'],
  trash: ['trash', 'delete'],
  check: ['checkmark', 'check'],
  chevron: ['chevron.right', 'chevron_right'],
  camera: ['camera.fill', 'photo_camera'],
  photos: ['photo.on.rectangle', 'photo_library'],
  subject: ['viewfinder', 'center_focus_strong'],
  aspect: ['aspectratio', 'aspect_ratio'],
} as const satisfies Record<string, readonly [SFSymbol, string]>;

export type IconName = keyof typeof ICONS;

type Props = {
  name: IconName;
  size?: number;
  color?: ColorValue;
  style?: StyleProp<ViewStyle>;
};

export function Icon({ name, size = 20, color = colors.text, style }: Props) {
  const [ios, web] = ICONS[name];
  return (
    <SymbolView
      name={{ ios, web: web as never }}
      size={size}
      tintColor={color}
      weight="regular"
      resizeMode="scaleAspectFit"
      style={[{ width: size, height: size }, style]}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}

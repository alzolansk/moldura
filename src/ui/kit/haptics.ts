import * as Haptics from 'expo-haptics';

import { useSettings } from '../../store';

function enabled(): boolean {
  return useSettings.getState().haptics;
}

/** Hápticos do app, todos respeitando o ajuste Vibração. */
export const haptic = {
  /** Cada marca do zoom e cada troca de modo. */
  selection() {
    if (enabled()) void Haptics.selectionAsync().catch(() => {});
  },
  light() {
    if (enabled()) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },
  /** Captura. */
  capture() {
    if (enabled()) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  },
  /** O frame encaixou. */
  success() {
    if (enabled()) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },
};

import { StyleSheet, Text, View } from 'react-native';

import { type Guide, LEVEL_LIMIT_DEG } from '../engine';
import { colors } from './theme';

type Props = { guide: Guide; tilt: number | null };

/** Frase curta, seta de direção e nível do horizonte. */
export function Guides({ guide, tilt }: Props) {
  const angle = (Math.atan2(guide.dy, guide.dx) * 180) / Math.PI;
  const showLevel = tilt != null && Math.abs(tilt) >= LEVEL_LIMIT_DEG;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.messageRow}>
        <View style={[styles.pill, guide.fit && { backgroundColor: colors.fit }]}>
          <Text style={[styles.message, guide.fit && { color: '#04210F' }]}>{guide.message}</Text>
        </View>
      </View>

      {guide.showArrow && !guide.fit && (
        <View style={styles.centerBox}>
          <Text style={[styles.arrow, { transform: [{ rotate: `${angle}deg` }] }]}>➜</Text>
        </View>
      )}

      {showLevel && (
        <View style={styles.centerBox}>
          <View style={styles.levelRef} />
          <View style={[styles.levelLine, { transform: [{ rotate: `${-(tilt ?? 0)}deg` }] }]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  messageRow: {
    position: 'absolute',
    top: 12,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  pill: {
    backgroundColor: colors.scrim,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
  },
  message: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  centerBox: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    color: colors.text,
    fontSize: 48,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 6,
    opacity: 0.9,
  },
  levelRef: {
    position: 'absolute',
    width: 160,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  levelLine: {
    position: 'absolute',
    width: 120,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.warn,
  },
});

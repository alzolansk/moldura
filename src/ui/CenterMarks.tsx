import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { LEVEL_LIMIT_DEG, type Phase } from '../engine';
import { colors, shadow } from './theme';

type Props = {
  phase: Phase;
  countdown: number | null;
  tilt: number | null;
  label: string | null;
  developing: boolean;
};

/** Mira, linha de nível, contagem da leitura e o aviso de revelação, no centro do visor. */
export function CenterMarks({ phase, countdown, tilt, label, developing }: Props) {
  const tilted = tilt != null && Math.abs(tilt) >= LEVEL_LIMIT_DEG;
  const active = phase !== 'idle' && phase !== 'capturing';
  const locked = phase === 'locked';
  const showLevel = active || tilted;
  const levelColor = tilted ? colors.yellow : locked ? colors.green : 'rgba(255,255,255,0.85)';

  return (
    <View pointerEvents="none" style={styles.fill}>
      {showLevel && (
        <View style={styles.center}>
          <View style={[styles.levelLine, { backgroundColor: levelColor, transform: [{ rotate: `${-(tilt ?? 0)}deg` }] }]} />
        </View>
      )}

      {(phase === 'targeting' || phase === 'zooming' || locked) && (
        <View style={styles.center}>
          <View style={[styles.crossH, { backgroundColor: locked ? colors.green : colors.yellow }]} />
          <View style={[styles.crossV, { backgroundColor: locked ? colors.green : colors.yellow }]} />
        </View>
      )}

      {locked && label ? (
        <View style={styles.center}>
          <View style={styles.lockedPill}>
            <View style={styles.dot} />
            <Text style={styles.lockedText}>{label}</Text>
          </View>
        </View>
      ) : null}

      {countdown != null && (
        <View style={styles.center}>
          <Text style={styles.countdown}>{countdown}</Text>
        </View>
      )}

      {developing && (
        <View style={styles.center}>
          <View style={styles.pill}>
            <ActivityIndicator size="small" color={colors.text} />
            <Text style={styles.pillText}>Revelando foto…</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  levelLine: { width: '46%', height: 1.5, borderRadius: 1 },
  crossH: { position: 'absolute', width: 16, height: 1.5 },
  crossV: { position: 'absolute', width: 1.5, height: 16 },
  countdown: { color: colors.text, fontSize: 64, fontWeight: '300', marginTop: 100, ...shadow },
  lockedPill: {
    marginTop: 110,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.green },
  lockedText: { color: colors.green, fontSize: 12, fontWeight: '600' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(20,20,20,0.85)',
  },
  pillText: { color: colors.text, fontSize: 13, fontWeight: '600' },
});

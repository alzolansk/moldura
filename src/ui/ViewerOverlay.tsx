import { StyleSheet, View } from 'react-native';

import { PHOTO_H, type Rect } from '../engine';
import { colors } from './theme';

type Props = { viewer: Rect; unit: number; grid: boolean };

/** Escurece o que fica fora da proporção escolhida e desenha a grade de terços. */
export function ViewerOverlay({ viewer, unit, grid }: Props) {
  const left = viewer.x * unit;
  const top = viewer.y * unit;
  const width = viewer.w * unit;
  const height = viewer.h * unit;
  const totalW = unit;
  const totalH = PHOTO_H * unit;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {top > 0.5 && <View style={[styles.mask, { left: 0, top: 0, width: totalW, height: top }]} />}
      {top > 0.5 && (
        <View style={[styles.mask, { left: 0, top: top + height, width: totalW, height: totalH - top - height }]} />
      )}
      {left > 0.5 && <View style={[styles.mask, { left: 0, top, width: left, height }]} />}
      {left > 0.5 && <View style={[styles.mask, { left: left + width, top, width: totalW - left - width, height }]} />}
      {grid && (
        <View style={{ position: 'absolute', left, top, width, height }}>
          <View style={[styles.v, { left: width / 3 }]} />
          <View style={[styles.v, { left: (2 * width) / 3 }]} />
          <View style={[styles.h, { top: height / 3 }]} />
          <View style={[styles.h, { top: (2 * height) / 3 }]} />
        </View>
      )}
    </View>
  );
}

const line = 'rgba(255,255,255,0.3)';
const styles = StyleSheet.create({
  mask: { position: 'absolute', backgroundColor: colors.mask },
  v: { position: 'absolute', top: 0, bottom: 0, width: StyleSheet.hairlineWidth, backgroundColor: line },
  h: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: line },
});

import { StyleSheet, View } from 'react-native';
import Animated, { type SharedValue, interpolateColor, useAnimatedStyle } from 'react-native-reanimated';

import type { Orientation } from '../../engine';
import { UI_ROTATION } from '../../engine';
import { GlassChip } from '../kit/GlassChip';
import { colors } from '../theme';

export type FrameValues = {
  /** Posição e tamanho em pontos, dentro do visor. */
  x: SharedValue<number>;
  y: SharedValue<number>;
  w: SharedValue<number>;
  h: SharedValue<number>;
  /** 0 escondido, 1 visível. */
  visible: SharedValue<number>;
  /** 0 seguindo o alvo (branco), 1 encaixado (verde). */
  fit: SharedValue<number>;
};

const STROKE = 2;
const IDLE = 'rgba(255,255,255,0.95)';

type Corner = 'tl' | 'tr' | 'bl' | 'br';

function CornerMark({ corner, f }: { corner: Corner; f: FrameValues }) {
  const style = useAnimatedStyle(() => {
    const w = f.w.get();
    const h = f.h.get();
    const len = Math.max(10, Math.min(26, w * 0.2, h * 0.2));
    const right = corner === 'tr' || corner === 'br';
    const bottom = corner === 'bl' || corner === 'br';
    return {
      width: len,
      height: len,
      opacity: f.visible.get(),
      borderColor: interpolateColor(f.fit.get(), [0, 1], [IDLE, colors.green]),
      transform: [
        { translateX: f.x.get() + (right ? w - len : 0) },
        { translateY: f.y.get() + (bottom ? h - len : 0) },
      ],
    };
  });
  return <Animated.View style={[styles.corner, styles[corner], style]} />;
}

/** Frame sugerido só pelos quatro cantos, como o visor de uma câmera profissional. */
export function FrameCorners({ f }: { f: FrameValues }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <CornerMark corner="tl" f={f} />
      <CornerMark corner="tr" f={f} />
      <CornerMark corner="bl" f={f} />
      <CornerMark corner="br" f={f} />
    </View>
  );
}

const CHIP_W = 260;
const CHIP_H = 28;
const GAP = 8;
/** Faixa da borda do visor ocupada pela dica quando o celular está deitado. */
export const STATUS_ZONE = 48;

type LabelProps = {
  f: FrameValues;
  label: string;
  orientation: Orientation;
  /** Tamanho do visor, para o rótulo não sair dele nem cobrir as pílulas de zoom. */
  bounds: { w: number; h: number; bottomReserve: number };
};

/** Chip com o nome do assunto, embaixo do frame do ponto de vista de quem segura o celular. */
export function SubjectChip({ f, label, orientation, bounds }: LabelProps) {
  const deg = UI_ROTATION[orientation];
  const style = useAnimatedStyle(() => {
    const x = f.x.get();
    const y = f.y.get();
    const w = f.w.get();
    const h = f.h.get();
    const half = CHIP_H / 2;
    let cx: number;
    let cy: number;
    if (orientation === 'portrait') {
      cx = x + w / 2;
      cy = y + h + GAP + half;
      // Encostou nas dicas e pílulas de zoom: vai para cima do frame, ou para dentro dele.
      const limit = bounds.h - bounds.bottomReserve - half;
      if (cy > limit) {
        cy = y - GAP - half >= half + 30 ? y - GAP - half : Math.min(y + h - GAP - half, limit);
      }
    } else {
      // Deitado, o "embaixo" do frame é a borda esquerda (topo à esquerda) ou a direita.
      const left = { out: x - GAP - half, in: x + GAP + half };
      const right = { out: x + w + GAP + half, in: x + w - GAP - half };
      const below = orientation === 'landscapeLeft' ? left : right;
      const above = orientation === 'landscapeLeft' ? right : left;
      const nearHint = (v: number) =>
        orientation === 'landscapeLeft' ? v - half < STATUS_ZONE : v + half > bounds.w - STATUS_ZONE;
      const onScreen = (v: number) => v - half >= 2 && v + half <= bounds.w - 2;
      cx = !nearHint(below.out) && onScreen(below.out) ? below.out : onScreen(above.out) ? above.out : above.in;
      cy = y + h / 2;
    }
    return {
      opacity: f.visible.get(),
      transform: [{ translateX: cx - CHIP_W / 2 }, { translateY: cy - half }, { rotate: `${deg}deg` }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.chip, style]}>
      <GlassChip text={label} icon="subject" maxWidth={CHIP_W} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  corner: { position: 'absolute', left: 0, top: 0 },
  tl: { borderTopWidth: STROKE, borderLeftWidth: STROKE, borderTopLeftRadius: 3 },
  tr: { borderTopWidth: STROKE, borderRightWidth: STROKE, borderTopRightRadius: 3 },
  bl: { borderBottomWidth: STROKE, borderLeftWidth: STROKE, borderBottomLeftRadius: 3 },
  br: { borderBottomWidth: STROKE, borderRightWidth: STROKE, borderBottomRightRadius: 3 },
  chip: { position: 'absolute', left: 0, top: 0, width: CHIP_W, height: CHIP_H, alignItems: 'center' },
});

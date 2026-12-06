import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { type Orientation, type Rect, UI_ROTATION, lerpRect } from '../engine';
import { colors, shadow } from './theme';

type Props = {
  frame: Rect | null;
  label: string | null;
  unit: number;
  orientation?: Orientation;
  /** Largura do visor em pontos, para o rótulo não sair da tela. */
  bounds?: { w: number; h: number };
};

const LABEL_H = 18;
const GAP = 6;
/** Faixa da borda do visor ocupada pela mensagem quando o celular está deitado. */
export const STATUS_ZONE = 44;

/** Alvo amarelo com o nome do assunto embaixo. Interpola a cada quadro de tela para deslizar. */
export function FrameOverlay({ frame, label, unit, orientation = 'portrait', bounds }: Props) {
  const target = useRef<Rect | null>(frame);
  target.current = frame;
  const [current, setCurrent] = useState<Rect | null>(frame);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setCurrent((prev) => {
        const t = target.current;
        if (!t) return null;
        if (!prev) return t;
        const next = lerpRect(prev, t, 0.3);
        const moved =
          Math.abs(next.x - prev.x) + Math.abs(next.y - prev.y) + Math.abs(next.w - prev.w) + Math.abs(next.h - prev.h);
        return moved < 0.0005 ? prev : next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (!current) return null;
  const left = current.x * unit;
  const top = current.y * unit;
  const width = current.w * unit;
  const height = current.h * unit;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[styles.frame, { left, top, width, height }]} />
      {label ? labelView(label, { left, top, width, height }, orientation, bounds) : null}
    </View>
  );
}

/** Rótulo embaixo do alvo, do ponto de vista de quem segura o celular. */
function labelView(
  label: string,
  r: { left: number; top: number; width: number; height: number },
  orientation: Orientation,
  bounds?: { w: number; h: number }
) {
  if (orientation === 'portrait') {
    return (
      <Text numberOfLines={1} style={[styles.label, { left: r.left - 40, width: r.width + 80, top: r.top + r.height + GAP }]}>
        {label}
      </Text>
    );
  }
  // Deitado, o "embaixo" do alvo é a borda esquerda (topo à esquerda) ou a direita (topo à direita).
  // Se o alvo encosta na borda da mensagem, o rótulo vai para o lado de cima do alvo, ou para dentro dele.
  const len = r.height + 80;
  const half = LABEL_H / 2;
  const W = bounds?.w ?? Infinity;
  const left = { out: r.left - GAP - half, in: r.left + GAP + half };
  const right = { out: r.left + r.width + GAP + half, in: r.left + r.width - GAP - half };
  const [bottom, top] = orientation === 'landscapeLeft' ? [left, right] : [right, left];
  const nearMessage = (x: number) =>
    orientation === 'landscapeLeft' ? x - half < STATUS_ZONE : x + half > W - STATUS_ZONE;
  const onScreen = (x: number) => x - half >= 2 && x + half <= W - 2;
  const cx = !nearMessage(bottom.out) && onScreen(bottom.out) ? bottom.out : onScreen(top.out) ? top.out : top.in;
  const cy = r.top + r.height / 2;
  return (
    <View
      style={{
        position: 'absolute',
        left: cx - len / 2,
        top: cy - half,
        width: len,
        height: LABEL_H,
        justifyContent: 'center',
        transform: [{ rotate: `${UI_ROTATION[orientation]}deg` }],
      }}
    >
      <Text numberOfLines={1} style={styles.sideLabel}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    borderRadius: 6,
    borderWidth: 2.5,
    borderColor: colors.frame,
  },
  sideLabel: {
    textAlign: 'center',
    color: colors.yellow,
    fontSize: 12,
    fontWeight: '600',
    ...shadow,
  },
  label: {
    position: 'absolute',
    textAlign: 'center',
    color: colors.yellow,
    fontSize: 12,
    fontWeight: '600',
    ...shadow,
  },
});

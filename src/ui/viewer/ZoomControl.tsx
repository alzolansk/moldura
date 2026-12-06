import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  type SharedValue,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { ZoomOption } from '../../../modules/moldura-camera';
import { haptic } from '../kit/haptics';
import { Glass } from '../kit/Glass';
import { Rotating } from '../Rotating';
import { colors, shadow, tabular } from '../theme';
import { activeIndex, formatZoom, formatZoomNumber } from './zoomFormat';

type Props = {
  options: ZoomOption[];
  /** Fator do dispositivo vezes isto dá o zoom mostrado. */
  multiplier: number;
  min: number;
  max: number;
  /** Zoom atual (fator do dispositivo), o que foi pedido à câmera. */
  zoom: number;
  /** O mesmo zoom, animado na UI thread. */
  zoomSV: SharedValue<number>;
  /** Toque numa pílula. */
  onSelect: (factor: number) => void;
  /** Arrasto na roda, no máximo uns 20 por segundo. */
  onDrag: (factor: number) => void;
  /** A roda abriu ou fechou (para a dica sair da frente). */
  onWheelChange?: (open: boolean) => void;
  width: number;
  deg: number;
};

/** Marcas por "stop" (cada vez que o zoom dobra). */
const TICKS_PER_STOP = 10;
const DEG_PER_STOP = 24;
const PX_PER_STOP = 92;
const DIAL_TOP = 34;
export const ZOOM_AREA_H = 112;
/** Altura das pílulas, que o rótulo do assunto e as dicas evitam. */
export const ZOOM_PILLS_H = 56;

export function ZoomControl({
  options,
  multiplier,
  min,
  max,
  zoom,
  zoomSV,
  onSelect,
  onDrag,
  onWheelChange,
  width,
  deg,
}: Props) {
  const wheelChanged = (v: boolean) => onWheelChange?.(v);
  const dMin = min * multiplier;
  const dMax = Math.min(max * multiplier, 25);
  const l0 = Math.log2(dMin);
  const stops = Math.max(1, Math.log2(dMax) - l0);
  const radius = width * 1.05;

  const open = useSharedValue(0);
  const dragging = useSharedValue(0);
  const start = useSharedValue(1);
  const lastSent = useSharedValue(0);
  const lastSentAt = useSharedValue(0);
  const [dialText, setDialText] = useState(() => formatZoom(zoom * multiplier));

  const ticks = useMemo(() => {
    const n = Math.floor(stops * TICKS_PER_STOP);
    return Array.from({ length: n + 1 }, (_, i) => i);
  }, [stops]);

  const pan = usePanGesture({
    activeOffsetX: [-6, 6],
    failOffsetY: [-24, 24],
    onActivate: () => {
      'worklet';
      start.set(zoomSV.get());
      dragging.set(1);
      open.set(withTiming(1, { duration: 140 }));
      scheduleOnRN(wheelChanged, true);
    },
    onUpdate: (e) => {
      'worklet';
      const z = Math.min(max, Math.max(min, start.get() * Math.pow(2, -e.translationX / PX_PER_STOP)));
      zoomSV.set(z);
      const now = Date.now();
      if (now - lastSentAt.get() > 50 && Math.abs(Math.log(z / (lastSent.get() || z))) > 0.005) {
        lastSentAt.set(now);
        lastSent.set(z);
        scheduleOnRN(onDrag, z);
      }
    },
    onFinalize: () => {
      'worklet';
      if (dragging.get()) scheduleOnRN(onDrag, zoomSV.get());
      dragging.set(0);
      open.set(
        withDelay(
          1100,
          withTiming(0, { duration: 220 }, (done) => done && scheduleOnRN(wheelChanged, false))
        )
      );
    },
  });

  // Uma marca por vez: toque háptico leve e o número em cima da roda.
  useAnimatedReaction(
    () => Math.floor((Math.log2(zoomSV.get() * multiplier) - l0) * TICKS_PER_STOP + 0.5),
    (now, prev) => {
      if (prev == null || now === prev || !open.get()) return;
      if (dragging.get()) scheduleOnRN(haptic.selection);
      scheduleOnRN(setDialText, formatZoom(zoomSV.get() * multiplier));
    },
    [multiplier, l0]
  );

  const pillsStyle = useAnimatedStyle(() => ({ opacity: 1 - open.get() }));
  const dialStyle = useAnimatedStyle(() => ({
    opacity: open.get(),
    transform: [{ translateY: (1 - open.get()) * 18 }],
  }));
  const rotor = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-(Math.log2(zoomSV.get() * multiplier) - l0) * DEG_PER_STOP}deg` }],
  }));

  const sel = activeIndex(options, zoom);
  const disk = { width: radius * 2, height: radius * 2, borderRadius: radius, left: width / 2 - radius, top: DIAL_TOP };

  const step = (dir: 1 | -1) => {
    const next = options[Math.min(options.length - 1, Math.max(0, sel + dir))];
    if (next) onSelect(next.factor);
  };

  return (
    <GestureDetector gesture={pan}>
      <View style={[styles.area, { width }]}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, dialStyle]}>
          <View style={[styles.disk, disk]} />
          <Animated.View style={[styles.rotor, disk, rotor]}>
            {ticks.map((i) => {
              const major = i % TICKS_PER_STOP === 0;
              return (
                <View
                  key={i}
                  style={[
                    StyleSheet.absoluteFill,
                    { transform: [{ rotate: `${(i / TICKS_PER_STOP) * DEG_PER_STOP}deg` }] },
                  ]}
                >
                  <View style={[styles.tick, { left: radius - 0.5 }, major && styles.tickMajor]} />
                </View>
              );
            })}
            {options.map((o) => (
              <View
                key={o.factor}
                style={[
                  StyleSheet.absoluteFill,
                  { transform: [{ rotate: `${(Math.log2(o.display) - l0) * DEG_PER_STOP}deg` }] },
                ]}
              >
                <Text style={[styles.dialLabel, { left: radius - 30 }]}>{formatZoomNumber(o.display)}</Text>
              </View>
            ))}
          </Animated.View>
          <View style={[styles.pointer, { left: width / 2 - 1 }]} />
          <Rotating deg={deg} style={[styles.dialValueBox, { left: width / 2 - 40 }]}>
            <Text style={styles.dialValue}>{dialText}</Text>
          </Rotating>
        </Animated.View>

        <Animated.View style={[styles.pillsRow, pillsStyle]}>
          <Glass radius={22} clear>
            <View
              style={styles.pills}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel="Zoom"
              accessibilityValue={{ text: formatZoom(zoom * multiplier) }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
            >
              {options.map((o, i) => {
                const active = i === sel;
                const text = active ? formatZoom(zoom * multiplier) : formatZoomNumber(o.display);
                return (
                  <Pressable
                    key={o.factor}
                    onPress={() => onSelect(o.factor)}
                    hitSlop={4}
                    style={[styles.pill, active && styles.pillActive]}
                    accessibilityRole="button"
                    accessibilityLabel={`Zoom ${formatZoomNumber(o.display)} vezes`}
                    accessibilityState={{ selected: active }}
                  >
                    <Rotating deg={deg}>
                      <Text style={[styles.pillText, active && styles.pillTextActive]}>{text}</Text>
                    </Rotating>
                  </Pressable>
                );
              })}
            </View>
          </Glass>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  area: { position: 'absolute', left: 0, bottom: 0, height: ZOOM_AREA_H, overflow: 'hidden' },
  disk: {
    position: 'absolute',
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  rotor: { position: 'absolute' },
  tick: { position: 'absolute', top: 6, width: 1, height: 7, backgroundColor: 'rgba(255,255,255,0.55)' },
  tickMajor: { height: 12, backgroundColor: colors.text },
  dialLabel: {
    position: 'absolute',
    top: 22,
    width: 60,
    textAlign: 'center',
    color: colors.text,
    fontSize: 12,
    fontWeight: '500',
    ...tabular,
  },
  pointer: {
    position: 'absolute',
    top: DIAL_TOP + 2,
    width: 2,
    height: 18,
    borderRadius: 1,
    backgroundColor: colors.yellow,
  },
  dialValueBox: { position: 'absolute', top: 6, width: 80, alignItems: 'center' },
  dialValue: { color: colors.yellow, fontSize: 15, fontWeight: '600', ...tabular, ...shadow },
  pillsRow: { position: 'absolute', left: 0, right: 0, bottom: 12, alignItems: 'center' },
  pills: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 3 },
  pill: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pillActive: { backgroundColor: 'rgba(0,0,0,0.35)' },
  pillText: { color: colors.text, fontSize: 12, fontWeight: '600', ...tabular },
  pillTextActive: { color: colors.yellow, fontSize: 13 },
});

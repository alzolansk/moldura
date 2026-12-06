import { BlurView } from 'expo-blur';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  useExclusiveGestures,
  useLongPressGesture,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import {
  MolduraCamera,
  type MolduraCameraHandle,
  MolduraCameraView,
  type RawScene,
  type ReadyEvent,
} from '../../modules/moldura-camera';
import {
  CAPTURE_ROTATION,
  type CompositionMode,
  FrameTracker,
  type FlowOutput,
  type Orientation,
  PHOTO_H,
  type Phase,
  type Rect,
  ShotFlow,
  UI_ROTATION,
  analyzeScene,
  computeGuide,
  isLandscape,
  nextOrientation,
  orientCrop,
  toPhotoCrop,
  viewerRect,
} from '../engine';
import { useSettings } from '../store';
import { GlassMenu, type MenuTile } from './controls/GlassMenu';
import { MODES, ModeSelector } from './controls/ModeSelector';
import { Shutter } from './controls/Shutter';
import { Thumbnail } from './controls/Thumbnail';
import { TopBar } from './controls/TopBar';
import { Glass } from './kit/Glass';
import { GlassChip } from './kit/GlassChip';
import { haptic } from './kit/haptics';
import { Icon } from './kit/Icon';
import { ReviewScreen } from './ReviewScreen';
import { Rotating } from './Rotating';
import { SettingsScreen } from './SettingsScreen';
import { ViewerOverlay } from './ViewerOverlay';
import { formatExposure } from './viewer/ExposureReadout';
import { EV_LIMIT, FocusIndicator, type FocusPoint, LockBadge, SUN_PX_PER_EV } from './viewer/FocusIndicator';
import { FrameCorners, type FrameValues, STATUS_ZONE, SubjectChip } from './viewer/FrameCorners';
import { LevelLine } from './viewer/LevelLine';
import { ZOOM_PILLS_H, ZoomControl } from './viewer/ZoomControl';
import { colors, shadow, tabular } from './theme';

/** Barra de cima, numa faixa preta acima do visor. */
const TOP_BAR = 52;
/** Mínimo para obturador e seletor de modo embaixo do visor. */
const BOTTOM_MIN = 168;
/** Quanto tempo o chip "Composição boa" fica na tela. */
const GOOD_MS = 2000;

const AnimatedBlur = Animated.createAnimatedComponent(BlurView);

type ZoomInfo = ReadyEvent & { multiplier: number };
type Review = { path: string; preview: string; crop: Rect | null; orientation: Orientation };
/** Partes da saída do fluxo que mudam pouco: só elas passam pelo estado do React. */
type Ui = {
  viewer: Rect;
  phase: Phase;
  message: string;
  detail?: string;
  label: string | null;
  countdown: number | null;
};

const IDLE: FlowOutput = {
  phase: 'idle',
  countdown: null,
  message: 'Toque em ✦ para ler a cena',
  tone: 'muted',
  showFrame: false,
  label: null,
};

function toUi(viewer: Rect, f: FlowOutput): Ui {
  return { viewer, phase: f.phase, message: f.message, detail: f.detail, label: f.label, countdown: f.countdown };
}

function sameUi(a: Ui, b: Ui): boolean {
  return (
    a.phase === b.phase &&
    a.message === b.message &&
    a.detail === b.detail &&
    a.label === b.label &&
    a.countdown === b.countdown &&
    a.viewer.x === b.viewer.x &&
    a.viewer.y === b.viewer.y &&
    a.viewer.w === b.viewer.w &&
    a.viewer.h === b.viewer.h
  );
}

export function CameraScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const settings = useSettings();
  const reduce = useReducedMotion();

  const cameraRef = useRef<MolduraCameraHandle>(null);
  const [tracker] = useState(() => new FrameTracker());
  const [flow] = useState(() => new ShotFlow(tracker));

  const [ui, setUi] = useState<Ui>(() => toUi(viewerRect(settings.aspect), IDLE));
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [thumb, setThumb] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [good, setGood] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [zoomInfo, setZoomInfo] = useState<ZoomInfo | null>(null);
  const [zoom, setZoom] = useState<number | undefined>(undefined);
  const [developing, setDeveloping] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [orientation, setOrientation] = useState<Orientation>('portrait');
  const [focus, setFocus] = useState<FocusPoint | null>(null);
  const [bias, setBias] = useState(0);
  const [readout, setReadout] = useState<string | null>(null);
  const [goodReason, setGoodReason] = useState<string | undefined>(undefined);
  const [wheelOpen, setWheelOpen] = useState(false);

  // Só lidos e escritos dentro de handlers.
  const orientationRef = useRef<Orientation>('portrait');
  const zoomRef = useRef<number | undefined>(undefined);
  const zoomInfoRef = useRef<ZoomInfo | null>(null);
  const uiRef = useRef<Ui | null>(null);
  const lastT = useRef(0);
  const lastFrame = useRef<Rect | null>(null);
  const lastPhase = useRef<Phase>('idle');
  const capturing = useRef(false);
  const readoutAt = useRef(0);
  const focusKey = useRef(0);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // Valores da UI thread: frame, nível, zoom, exposição e efeitos.
  const frame: FrameValues = {
    x: useSharedValue(0),
    y: useSharedValue(0),
    w: useSharedValue(0),
    h: useSharedValue(0),
    visible: useSharedValue(0),
    fit: useSharedValue(0),
  };
  const tilt = useSharedValue(Number.NaN);
  const zoomSV = useSharedValue(1);
  const biasSV = useSharedValue(0);
  const biasDragging = useSharedValue(0);
  const focusShown = useSharedValue(0);
  const blink = useSharedValue(0);
  const modeBlur = useSharedValue(0);
  const panAxis = useSharedValue(0);
  const biasStart = useSharedValue(0);
  const biasSentAt = useSharedValue(0);

  // Visor 3:4 com a largura toda, entre a barra de cima e os controles de baixo.
  const avail = height - insets.top - insets.bottom;
  let camW = width;
  let camH = camW * PHOTO_H;
  if (camH > avail - TOP_BAR - BOTTOM_MIN) {
    camH = avail - TOP_BAR - BOTTOM_MIN;
    camW = camH / PHOTO_H;
  }
  const unit = camW;
  const deg = UI_ROTATION[orientation];
  const landscape = isLandscape(orientation);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    const pending = timers.current;
    return () => {
      sub.remove();
      for (const t of Object.values(pending)) clearTimeout(t);
    };
  }, []);

  const later = useCallback((key: string, ms: number, fn: () => void) => {
    if (timers.current[key]) clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(fn, ms);
  }, []);

  const showToast = useCallback(
    (message: string) => {
      setToast(message);
      later('toast', 2000, () => setToast(null));
    },
    [later]
  );

  const pushUi = useCallback((next: Ui) => {
    if (uiRef.current && sameUi(uiRef.current, next)) return;
    uiRef.current = next;
    setUi(next);
  }, []);

  const hideFrame = useCallback(() => {
    frame.visible.set(withTiming(0, { duration: 160 }));
    frame.fit.set(withTiming(0, { duration: 160 }));
  }, [frame.visible, frame.fit]);

  // Troca de modo ou proporção recomeça a leitura.
  const resetFlow = useCallback(
    (aspect = useSettings.getState().aspect) => {
      flow.cancel(lastT.current);
      lastFrame.current = null;
      lastPhase.current = 'idle';
      hideFrame();
      setGood(null);
      pushUi(toUi(viewerRect(aspect), IDLE));
    },
    [flow, hideFrame, pushUi]
  );

  const applyZoom = useCallback(
    (factor: number, animate: boolean) => {
      zoomRef.current = factor;
      setZoom(factor);
      zoomSV.set(animate ? withTiming(factor, { duration: reduce ? 0 : 260 }) : factor);
    },
    [zoomSV, reduce]
  );

  const capture = useCallback(async () => {
    if (capturing.current || !cameraRef.current) return;
    capturing.current = true;
    flow.capturing(lastT.current);
    const crop = lastFrame.current;
    const shotOrientation = orientationRef.current;
    haptic.capture();
    setDeveloping(true);
    blink.set(withSequence(withTiming(1, { duration: 40 }), withTiming(0, { duration: 200 })));
    try {
      const result = await cameraRef.current.capturePhoto({
        review: true,
        rotation: CAPTURE_ROTATION[shotOrientation],
      });
      if (result.path) setReview({ path: result.path, preview: result.uri, crop, orientation: shotOrientation });
    } catch (e) {
      showToast(`Não fotografou: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setDeveloping(false);
      capturing.current = false;
      flow.done(lastT.current);
      lastPhase.current = 'idle';
      hideFrame();
      pushUi(toUi(viewerRect(useSettings.getState().aspect), { ...IDLE, message: 'Toque em ↻ para ler outra cena' }));
    }
  }, [blink, flow, hideFrame, pushUi, showToast]);

  const onScene = useCallback(
    (raw: RawScene) => {
      lastT.current = raw.t;
      const s = useSettings.getState();
      const o = nextOrientation(orientationRef.current, raw.roll, raw.gz);
      if (o !== orientationRef.current) {
        orientationRef.current = o;
        setOrientation(o);
      }
      const scene = analyzeScene(raw, o);
      const out = tracker.update(scene, s.mode, s.aspect);
      const guide = computeGuide(out.frame, out.viewer, scene.tilt, s.tolerance, out.confident, o);
      const zi = zoomInfoRef.current;
      const z = zoomRef.current;
      // Zoom automático até a lente mais longa (ou 3x digital em aparelhos de uma lente só).
      const maxAuto = zi
        ? Math.min(zi.maxZoom ?? 10, Math.max(...zi.zoomOptions.map((x) => x.factor), (zi.minZoom ?? 1) * 3))
        : 1;
      const fo = flow.update({
        now: raw.t,
        out,
        guide,
        labels: raw.labels,
        light: raw.light,
        zoom: zi && z != null ? { zoom: z, min: zi.minZoom ?? 1, max: maxAuto } : null,
        autoCapture: s.autoCapture,
        tolerance: s.tolerance,
        scene,
      });
      lastFrame.current = out.frame;

      if (fo.notice) showToast(fo.notice);
      if (fo.zoomTo != null) applyZoom(fo.zoomTo, true);
      const prev = lastPhase.current;
      if (fo.phase === 'locked' && prev !== 'locked') {
        haptic.success();
        setGood(fo.detail ? `${fo.message} · ${fo.detail}` : fo.message);
        setGoodReason(fo.detail);
        later('good', GOOD_MS, () => setGood(null));
      }
      if (fo.phase === 'targeting' && prev === 'scanning') haptic.light();
      lastPhase.current = fo.phase;
      if (fo.capture) void capture();

      // Frame: só shared values, a animação roda na UI thread.
      // O motor esconde o frame no encaixe; aqui ele fica, com os cantos verdes.
      const fit = fo.phase === 'locked' || fo.phase === 'capturing' ? 1 : 0;
      const f = fo.showFrame || fit ? out.frame : null;
      if (f) {
        const to = { x: f.x * unit, y: f.y * unit, w: f.w * unit, h: f.h * unit };
        const appearing = frame.visible.get() < 0.05;
        const t = { duration: 160 };
        frame.x.set(appearing ? to.x : withTiming(to.x, t));
        frame.y.set(appearing ? to.y : withTiming(to.y, t));
        frame.w.set(appearing ? to.w : withTiming(to.w, t));
        frame.h.set(appearing ? to.h : withTiming(to.h, t));
        frame.visible.set(withTiming(1, { duration: 180 }));
      } else if (frame.visible.get() > 0) {
        frame.visible.set(withTiming(0, { duration: 160 }));
      }
      frame.fit.set(withTiming(fit, { duration: 320 }));

      if (scene.tilt == null) tilt.set(Number.NaN);
      else if (Number.isNaN(tilt.get())) tilt.set(scene.tilt);
      else tilt.set(withTiming(scene.tilt, { duration: 120 }));

      pushUi(toUi(out.viewer, fo));

      // Leitura de exposição, no máximo 4 vezes por segundo.
      if (raw.exposure && raw.t - readoutAt.current > 250) {
        readoutAt.current = raw.t;
        setReadout(formatExposure(raw.exposure));
      }
    },
    [
      tracker,
      flow,
      capture,
      showToast,
      applyZoom,
      later,
      pushUi,
      unit,
      frame.x,
      frame.y,
      frame.w,
      frame.h,
      frame.visible,
      frame.fit,
      tilt,
    ]
  );

  const onScanButton = useCallback(() => {
    if (flow.phase === 'idle') {
      flow.startScan(lastT.current);
      haptic.light();
    } else if (flow.phase !== 'capturing') {
      resetFlow();
    }
  }, [flow, resetFlow]);

  const changeMode = useCallback(
    (mode: CompositionMode) => {
      if (mode === useSettings.getState().mode) return;
      haptic.selection();
      if (!reduce) modeBlur.set(withSequence(withTiming(1, { duration: 90 }), withTiming(0, { duration: 260 })));
      useSettings.getState().set({ mode });
      resetFlow();
    },
    [reduce, modeBlur, resetFlow]
  );

  const swipeMode = useCallback(
    (dir: 1 | -1) => {
      const i = MODES.findIndex((m) => m.value === useSettings.getState().mode);
      const next = MODES[i + dir];
      if (next) changeMode(next.value);
    },
    [changeMode]
  );

  // Foco e exposição.
  const focusAt = useCallback(
    (x: number, y: number, locked: boolean) => {
      focusKey.current += 1;
      setFocus({ x, y, key: focusKey.current, locked });
      focusShown.set(1);
      biasSV.set(0);
      setBias(0);
      void cameraRef.current?.focusAt(x / camW, y / camH, locked).catch(() => {});
      if (locked) {
        haptic.capture();
        if (timers.current.focus) clearTimeout(timers.current.focus);
      } else {
        later('focus', 5000, () => {
          setFocus((f) => (f && !f.locked ? null : f));
          focusShown.set(0);
        });
      }
    },
    [camW, camH, focusShown, biasSV, later]
  );

  const onBiasDrag = useCallback(
    (ev: number, done: boolean) => {
      setBias(ev);
      if (done && !focus?.locked) {
        later('focus', 5000, () => {
          setFocus((f) => (f && !f.locked ? null : f));
          focusShown.set(0);
        });
      }
    },
    [focus, later, focusShown]
  );

  const onFocusReset = useCallback(() => {
    setFocus((f) => (f && !f.locked ? null : f));
    if (!focus?.locked) {
      focusShown.set(0);
      biasSV.set(0);
      setBias(0);
    }
  }, [focus, focusShown, biasSV]);

  // Gestos do visor: tocar foca, segurar trava AE/AF, arrastar na vertical ajusta a exposição
  // e deslizar na horizontal troca o modo. A faixa das pílulas de zoom fica com o zoom.
  const zoomBand = camH - ZOOM_PILLS_H;
  const tap = useTapGesture({
    maxDistance: 12,
    onActivate: (e) => {
      'worklet';
      if (e.y < zoomBand) scheduleOnRN(focusAt, e.x, e.y, false);
    },
  });
  const hold = useLongPressGesture({
    minDuration: 550,
    maxDistance: 12,
    onActivate: (e) => {
      'worklet';
      if (e.y < zoomBand) scheduleOnRN(focusAt, e.x, e.y, true);
    },
  });
  const pan = usePanGesture({
    minDistance: 12,
    onActivate: (e) => {
      'worklet';
      // -1: eixo ainda não decidido (decide no primeiro movimento); 0: nada a fazer.
      panAxis.set(e.y > zoomBand + 4 ? 0 : -1);
    },
    onUpdate: (e) => {
      'worklet';
      if (panAxis.get() === -1) {
        const ax = Math.abs(e.translationX);
        const ay = Math.abs(e.translationY);
        if (Math.max(ax, ay) < 2) return;
        if (ay > ax && focusShown.get()) {
          panAxis.set(2);
          biasStart.set(biasSV.get() + e.translationY / SUN_PX_PER_EV);
          biasDragging.set(1);
        } else {
          panAxis.set(ay > ax ? 0 : 1);
        }
      }
      if (panAxis.get() !== 2) return;
      const ev = Math.min(EV_LIMIT, Math.max(-EV_LIMIT, biasStart.get() - e.translationY / SUN_PX_PER_EV));
      const prev = biasSV.get();
      biasSV.set(ev);
      if ((prev < 0 && ev >= 0) || (prev > 0 && ev <= 0)) scheduleOnRN(haptic.selection);
      const now = Date.now();
      if (now - biasSentAt.get() > 60) {
        biasSentAt.set(now);
        scheduleOnRN(onBiasDrag, ev, false);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (panAxis.get() === 1 && Math.abs(e.translationX) > 50) scheduleOnRN(swipeMode, e.translationX < 0 ? 1 : -1);
    },
    onFinalize: () => {
      'worklet';
      if (panAxis.get() === 2) scheduleOnRN(onBiasDrag, biasSV.get(), true);
      biasDragging.set(0);
      panAxis.set(0);
    },
  });
  const tapOrHold = useExclusiveGestures(hold, tap);
  const viewerGesture = useCompetingGestures(pan, tapOrHold);

  const onSave = useCallback(
    async (look: string) => {
      if (!review) return;
      const s = useSettings.getState();
      try {
        const crop = review.crop ?? viewerRect(s.aspect);
        // O recorte vem da tela (sempre em pé); a foto pode ter saído deitada.
        const photoCrop = orientCrop(toPhotoCrop(crop), review.orientation);
        const res = await MolduraCamera.saveEdited(review.path, look, photoCrop, s.saveCrop);
        if (res.uri) setThumb(res.uri);
        setReview(null);
        showToast(res.savedCrop ? 'Foto e recorte salvos' : 'Foto salva na galeria');
      } catch (e) {
        showToast(`Não salvou: ${e instanceof Error ? e.message : String(e)}`);
      }
    },
    [review, showToast]
  );

  const onDelete = useCallback(() => {
    if (review) MolduraCamera.discardCapture(review.path);
    setReview(null);
  }, [review]);

  const blinkStyle = useAnimatedStyle(() => ({ opacity: blink.get() }));
  const blurProps = useAnimatedProps(() => ({ intensity: modeBlur.get() * 40 }));
  const blurStyle = useAnimatedStyle(() => ({ opacity: modeBlur.get() > 0.01 ? 1 : 0 }));

  const phase = ui.phase;
  const locked = phase === 'locked' || phase === 'capturing';
  const scanIcon = phase === 'idle' ? (flow.hasShot ? 'reread' : 'read') : 'cancel';
  const scanLabel = phase === 'idle' ? (flow.hasShot ? 'Ler outra cena' : 'Ler a cena') : 'Cancelar a leitura';
  const canMute = zoomInfo?.canMuteShutter ?? false;

  // Dica de uma linha: a frase do fluxo. Com o frame encaixado, o chip "Composição boa" fala por ela
  // e depois só fica o comentário da luz, se ele vier.
  let hintText: string | null = null;
  if (phase === 'locked') hintText = !good && ui.detail && ui.detail !== goodReason ? ui.detail : null;
  else if (phase !== 'capturing' && ui.message) hintText = ui.detail ? `${ui.message} · ${ui.detail}` : ui.message;

  const toggle = (key: 'grid' | 'level' | 'haptics' | 'autoCapture', label: string) => {
    const on = !useSettings.getState()[key];
    useSettings.getState().set({ [key]: on });
    if (key === 'haptics' && on) haptic.light();
    showToast(`${label} ${on ? 'ligada' : 'desligada'}`);
  };

  const tiles: MenuTile[] = [
    { key: 'grid', label: 'Grade', icon: 'grid', on: settings.grid, onPress: () => toggle('grid', 'Grade') },
    {
      key: 'level',
      label: 'Nível',
      icon: 'level',
      on: settings.level,
      onPress: () => useSettings.getState().set({ level: !settings.level }),
    },
    {
      key: 'haptics',
      label: 'Vibração',
      icon: 'haptics',
      on: settings.haptics,
      onPress: () => toggle('haptics', 'Vibração'),
    },
    {
      key: 'sound',
      label: 'Som',
      icon: settings.shutterSound || !canMute ? 'soundOn' : 'soundOff',
      on: settings.shutterSound || !canMute,
      unavailable: !canMute,
      hint: canMute ? 'Som do obturador' : 'O iOS não deixa desligar o som do obturador neste iPhone ou nesta região',
      onPress: () => {
        if (!canMute) showToast('O iOS não deixa desligar o som aqui');
        else useSettings.getState().set({ shutterSound: !settings.shutterSound });
      },
    },
    {
      key: 'auto',
      label: 'Captura auto.',
      icon: 'autoCaptureOn',
      on: settings.autoCapture,
      onPress: () => toggle('autoCapture', 'Captura automática'),
    },
    {
      key: 'settings',
      label: 'Ajustes',
      icon: 'settings',
      onPress: () => {
        setMenuOpen(false);
        setSettingsOpen(true);
      },
    },
  ];

  const viewerTop = insets.top + TOP_BAR;

  return (
    <View style={styles.root}>
      <View style={[styles.topBar, { top: insets.top, height: TOP_BAR }]}>
        <TopBar
          aspect={settings.aspect}
          onAspect={(aspect) => {
            if (aspect === settings.aspect) return;
            haptic.selection();
            settings.set({ aspect });
            resetFlow(aspect);
          }}
          flash={settings.flash}
          hasFlash={zoomInfo?.hasFlash ?? false}
          onFlash={(flash) => {
            haptic.selection();
            settings.set({ flash });
          }}
          autoCapture={settings.autoCapture}
          onAutoCapture={(autoCapture) => {
            haptic.selection();
            settings.set({ autoCapture });
            showToast(autoCapture ? 'Captura automática ligada' : 'Captura automática desligada');
          }}
          menuOpen={menuOpen}
          onMenu={() => setMenuOpen((v) => !v)}
          orientation={orientation}
          deg={deg}
        />
      </View>

      <GestureDetector gesture={viewerGesture}>
        <View
          style={[styles.camera, { top: viewerTop, left: (width - camW) / 2, width: camW, height: camH }]}
          accessibilityLabel="Visor. Toque para focar, segure para travar foco e exposição, deslize para trocar a composição"
        >
          <MolduraCameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            active={appActive && !settingsOpen && !review}
            analysisRate={8}
            zoomFactor={zoom}
            exposureBias={bias}
            flashMode={settings.flash}
            shutterSound={settings.shutterSound}
            onScene={(e) => onScene(e.nativeEvent)}
            onFocusReset={onFocusReset}
            onReady={(e) => {
              const r = e.nativeEvent;
              setCameraError(null);
              const options = r.zoomOptions ?? [];
              const multiplier =
                r.displayMultiplier ?? (options.length > 0 ? options[0].display / options[0].factor : 1);
              const info = { ...r, zoomOptions: options, multiplier };
              zoomInfoRef.current = info;
              setZoomInfo(info);
              if (typeof r.zoom === 'number') applyZoom(r.zoom, false);
            }}
            onCameraError={(e) => setCameraError(e.nativeEvent.message)}
          />
          <AnimatedBlur
            pointerEvents="none"
            tint="dark"
            animatedProps={blurProps}
            style={[StyleSheet.absoluteFill, blurStyle]}
          />
          <ViewerOverlay viewer={ui.viewer} unit={unit} grid={settings.grid} />
          <FrameCorners f={frame} />
          {ui.label ? (
            <SubjectChip
              f={frame}
              label={ui.label}
              orientation={orientation}
              bounds={{ w: camW, h: camH, bottomReserve: ZOOM_PILLS_H + 44 }}
            />
          ) : null}
          <Rotating deg={deg} pointerEvents="none" style={StyleSheet.absoluteFill}>
            <LevelLine tilt={tilt} enabled={settings.level} width={Math.min(camW, camH) * 0.46} />
          </Rotating>
          {focus ? (
            <FocusIndicator point={focus} bias={biasSV} dragging={biasDragging} bounds={{ w: camW, h: camH }} />
          ) : null}

          <View pointerEvents="none" style={styles.topOverlay}>
            {readout ? <Text style={styles.readout}>{readout}</Text> : null}
            {focus?.locked ? <LockBadge /> : null}
            {toast ? <GlassChip text={toast} maxWidth={camW - 32} /> : null}
          </View>

          {ui.countdown != null ? (
            <Rotating deg={deg} pointerEvents="none" style={styles.center}>
              <Text style={styles.countdown} accessibilityLiveRegion="polite">
                {ui.countdown}
              </Text>
            </Rotating>
          ) : null}
          {developing ? (
            <Rotating deg={deg} pointerEvents="none" style={styles.center}>
              <GlassChip text="Revelando foto…" busy />
            </Rotating>
          ) : null}

          {landscape ? (
            // Deitado, a dica corre pela borda do visor que fica embaixo para quem segura.
            <View
              pointerEvents="none"
              style={[
                styles.sideHint,
                {
                  width: camH - 40,
                  left: (camW - (camH - 40)) / 2,
                  top: camH / 2 - 14,
                  transform: [
                    { translateX: (orientation === 'landscapeLeft' ? -1 : 1) * (camW / 2 - STATUS_ZONE / 2) },
                    { rotate: `${deg}deg` },
                  ],
                },
              ]}
            >
              {good ? (
                <GlassChip text={good} icon="good" iconColor={colors.green} maxWidth={camH - 40} />
              ) : hintText ? (
                <GlassChip text={hintText} maxWidth={camH - 40} />
              ) : null}
            </View>
          ) : (
            <View pointerEvents="none" style={[styles.hint, { bottom: ZOOM_PILLS_H + 6 }]}>
              {wheelOpen ? null : good ? (
                <GlassChip text={good} icon="good" iconColor={colors.green} maxWidth={camW - 24} />
              ) : hintText ? (
                <GlassChip text={hintText} maxWidth={camW - 24} />
              ) : null}
            </View>
          )}

          {zoomInfo && zoomInfo.zoomOptions.length > 1 ? (
            <ZoomControl
              options={zoomInfo.zoomOptions}
              multiplier={zoomInfo.multiplier}
              min={zoomInfo.minZoom ?? zoomInfo.zoomOptions[0].factor}
              max={zoomInfo.maxZoom ?? zoomInfo.zoomOptions[zoomInfo.zoomOptions.length - 1].factor}
              zoom={zoom ?? 1}
              zoomSV={zoomSV}
              onSelect={(f) => {
                haptic.selection();
                applyZoom(f, true);
              }}
              onDrag={(f) => {
                zoomRef.current = f;
                setZoom(f);
              }}
              onWheelChange={setWheelOpen}
              width={camW}
              deg={deg}
            />
          ) : null}

          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.blink, blinkStyle]} />
          {cameraError ? (
            <View style={styles.center}>
              <Text style={styles.errorText}>{cameraError}</Text>
            </View>
          ) : null}
        </View>
      </GestureDetector>

      <View style={[styles.bottom, { top: viewerTop + camH, bottom: insets.bottom }]}>
        <View style={styles.controls}>
          <Thumbnail
            uri={thumb}
            deg={deg}
            onPress={() => {
              void Linking.openURL('photos-redirect://').catch(() => showToast('Não abriu a galeria'));
            }}
          />
          <Shutter onPress={() => void capture()} fit={locked} disabled={!!review} />
          <Pressable
            onPress={onScanButton}
            hitSlop={8}
            style={({ pressed }) => pressed && styles.pressed}
            accessibilityRole="button"
            accessibilityLabel={scanLabel}
          >
            <Glass radius={24} style={styles.scan}>
              <Rotating deg={deg}>
                <Icon
                  name={scanIcon}
                  size={scanIcon === 'cancel' ? 18 : 21}
                  color={scanIcon === 'read' ? colors.yellow : colors.text}
                />
              </Rotating>
            </Glass>
          </Pressable>
        </View>
        <ModeSelector mode={settings.mode} onChange={changeMode} width={width} />
      </View>

      <GlassMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        tiles={tiles}
        bottomInset={insets.bottom}
        deg={deg}
      />

      {review ? (
        <ReviewScreen path={review.path} preview={review.preview} insets={insets} onSave={onSave} onDelete={onDelete} />
      ) : null}

      <SettingsScreen visible={settingsOpen} onClose={() => setSettingsOpen(false)} canMuteShutter={canMute} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: { position: 'absolute', left: 0, right: 0, zIndex: 2 },
  camera: { position: 'absolute', overflow: 'hidden', backgroundColor: '#0A0A0A' },
  blink: { backgroundColor: '#000' },
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  topOverlay: { position: 'absolute', top: 8, left: 0, right: 0, alignItems: 'center', gap: 8 },
  readout: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.3,
    ...tabular,
    ...shadow,
  },
  countdown: { color: colors.text, fontSize: 80, fontWeight: '200', ...tabular, ...shadow },
  hint: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  sideHint: { position: 'absolute', height: 28, alignItems: 'center', justifyContent: 'center' },
  errorText: { color: colors.text, fontSize: 15, textAlign: 'center' },
  bottom: { position: 'absolute', left: 0, right: 0, justifyContent: 'space-evenly' },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 32,
  },
  pressed: { opacity: 0.6 },
  scan: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Image,
  Linking,
  type GestureResponderEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  MolduraCamera,
  type MolduraCameraHandle,
  MolduraCameraView,
  type RawScene,
  type ZoomOption,
} from '../../modules/moldura-camera';
import {
  ASPECT_KEYS,
  type AspectKey,
  type CompositionMode,
  FrameTracker,
  type Guide,
  PHOTO_H,
  type Point,
  type Rect,
  analyzeScene,
  computeGuide,
  toPhotoCrop,
  viewerRect,
} from '../engine';
import { useSettings } from '../store';
import { Chips } from './Chips';
import { FrameOverlay } from './FrameOverlay';
import { Guides } from './Guides';
import { SettingsSheet } from './SettingsSheet';
import { ZoomBar } from './ZoomBar';
import { ViewerOverlay } from './ViewerOverlay';
import { colors } from './theme';

const TOP_BAR = 52;
const BOTTOM_MIN = 170;
/** Tempo encaixado (ms) antes da captura automática. */
const FIT_HOLD_MS = 500;

type ViewState = {
  frame: Rect | null;
  subject: Point | null;
  viewer: Rect;
  guide: Guide;
  tilt: number | null;
  locked: boolean;
};

const MODE_OPTIONS: { value: CompositionMode; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'thirds', label: 'Terços' },
  { value: 'center', label: 'Centro' },
];

const ASPECT_OPTIONS: { value: AspectKey; label: string }[] = ASPECT_KEYS.map((k) => ({ value: k, label: k }));

function initialView(aspect: AspectKey): ViewState {
  const viewer = viewerRect(aspect);
  return {
    frame: null,
    subject: null,
    viewer,
    guide: computeGuide(null, viewer, null, 'media', true),
    tilt: null,
    locked: false,
  };
}

export function CameraScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const settings = useSettings();
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const cameraRef = useRef<MolduraCameraHandle>(null);
  const tracker = useRef(new FrameTracker()).current;
  const [view, setView] = useState<ViewState>(() => initialView(settings.aspect));
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [thumb, setThumb] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [zoomOptions, setZoomOptions] = useState<ZoomOption[]>([]);
  const [zoom, setZoom] = useState<number | undefined>(undefined);
  const flash = useRef(new Animated.Value(0)).current;

  const fitSince = useRef<number | null>(null);
  const autoBlocked = useRef(false);
  const capturing = useRef(false);
  const lastHaptic = useRef(0);
  const lastFrame = useRef<Rect | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Visor 3:4 o maior possível, deixando espaço para os controles.
  const maxCamH = height - insets.top - insets.bottom - TOP_BAR - BOTTOM_MIN;
  let camW = width;
  let camH = camW * PHOTO_H;
  if (camH > maxCamH) {
    camH = maxCamH;
    camW = camH / PHOTO_H;
  }
  const unit = camW;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    tracker.reset();
    fitSince.current = null;
    autoBlocked.current = false;
    lastFrame.current = null;
    setView(initialView(settings.aspect));
  }, [settings.mode, settings.aspect, tracker]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 1800);
  }, []);

  const capture = useCallback(async () => {
    if (capturing.current || !cameraRef.current) return;
    capturing.current = true;
    Animated.sequence([
      Animated.timing(flash, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(flash, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
    try {
      const s = settingsRef.current;
      const region = lastFrame.current ?? viewerRect(s.aspect);
      const result = await cameraRef.current.capturePhoto({ crop: toPhotoCrop(region), saveCrop: s.saveCrop });
      if (result.uri) setThumb(result.uri);
      showToast(result.savedCrop ? 'Foto e recorte salvos' : 'Foto salva na galeria');
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      showToast(`Não salvou: ${message}`);
    } finally {
      capturing.current = false;
    }
  }, [flash, showToast]);

  const onScene = useCallback(
    (raw: RawScene) => {
      const s = settingsRef.current;
      const scene = analyzeScene(raw);
      const out = tracker.update(scene, s.mode, s.aspect);
      const guide = computeGuide(out.frame, out.viewer, scene.tilt, s.tolerance, out.confident);
      lastFrame.current = out.frame;

      if (guide.fit) {
        if (fitSince.current == null) {
          fitSince.current = raw.t;
          if (s.haptics && raw.t - lastHaptic.current > 1000) {
            lastHaptic.current = raw.t;
            MolduraCamera.haptic('success');
          }
        } else if (s.autoCapture && !autoBlocked.current && raw.t - fitSince.current >= FIT_HOLD_MS) {
          autoBlocked.current = true;
          void capture();
        }
      } else {
        fitSince.current = null;
        autoBlocked.current = false;
      }

      setView({
        frame: out.frame,
        subject: out.confident ? scene.subject : null,
        viewer: out.viewer,
        guide,
        tilt: scene.tilt,
        locked: out.locked,
      });
    },
    [tracker, capture]
  );

  const changeZoom = useCallback(
    (factor: number) => {
      setZoom(factor);
      // A cena muda inteira com a troca de lente: recomeça a sugestão.
      tracker.reset();
      fitSince.current = null;
      autoBlocked.current = false;
      lastFrame.current = null;
      if (settingsRef.current.haptics) MolduraCamera.haptic('light');
    },
    [tracker]
  );

  const onTapViewer = useCallback(
    (e: GestureResponderEvent) => {
      const f = lastFrame.current;
      if (!f) return;
      const x = e.nativeEvent.locationX / unit;
      const y = e.nativeEvent.locationY / unit;
      const inside = x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h;
      if (!inside && !tracker.locked) return;
      tracker.setLocked(!tracker.locked);
      setView((v) => ({ ...v, locked: tracker.locked }));
      if (settingsRef.current.haptics) MolduraCamera.haptic('light');
      showToast(tracker.locked ? 'Frame travado' : 'Frame liberado');
    },
    [tracker, unit, showToast]
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.topBar}>
        <Chips options={MODE_OPTIONS} value={settings.mode} onChange={(mode) => settings.set({ mode })} />
        <Pressable onPress={() => setSettingsOpen(true)} hitSlop={10} style={styles.gear}>
          <Text style={styles.gearText}>⚙︎</Text>
        </Pressable>
      </View>

      <Pressable onPress={onTapViewer} style={[styles.camera, { width: camW, height: camH }]}>
        <MolduraCameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          active={appActive && !settingsOpen}
          analysisRate={8}
          zoomFactor={zoom}
          onScene={(e) => onScene(e.nativeEvent)}
          onReady={(e) => {
            setCameraError(null);
            setZoomOptions(e.nativeEvent.zoomOptions ?? []);
            if (typeof e.nativeEvent.zoom === 'number') setZoom(e.nativeEvent.zoom);
          }}
          onCameraError={(e) => setCameraError(e.nativeEvent.message)}
        />
        <ViewerOverlay viewer={view.viewer} unit={unit} grid={settings.grid} />
        <FrameOverlay
          frame={view.frame}
          subject={view.subject}
          unit={unit}
          fit={view.guide.fit}
          locked={view.locked}
        />
        <Guides guide={view.guide} tilt={view.tilt} />
        <View pointerEvents="box-none" style={styles.zoomRow}>
          <ZoomBar options={zoomOptions} zoom={zoom ?? 1} onChange={changeZoom} />
        </View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, { opacity: flash }]} />
        {cameraError && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{cameraError}</Text>
          </View>
        )}
      </Pressable>

      <View style={styles.bottom}>
        <Chips options={ASPECT_OPTIONS} value={settings.aspect} onChange={(aspect) => settings.set({ aspect })} />
        <View style={styles.shutterRow}>
          <Pressable
            style={styles.thumb}
            onPress={() => {
              void Linking.openURL('photos-redirect://').catch(() => showToast('Não abriu a galeria'));
            }}
          >
            {thumb ? <Image source={{ uri: thumb }} style={styles.thumbImage} /> : null}
          </Pressable>

          <Pressable
            onPress={() => void capture()}
            style={({ pressed }) => [
              styles.shutter,
              view.guide.fit && { borderColor: colors.fit },
              pressed && { transform: [{ scale: 0.94 }] },
            ]}
          >
            <View style={styles.shutterInner} />
          </Pressable>

          <Pressable
            onPress={() => settings.set({ autoCapture: !settings.autoCapture })}
            style={[styles.autoPill, settings.autoCapture && styles.autoPillOn]}
          >
            <Text style={[styles.autoText, settings.autoCapture && styles.autoTextOn]}>AUTO</Text>
          </Pressable>
        </View>
      </View>

      {toast && (
        <View pointerEvents="none" style={[styles.toast, { bottom: insets.bottom + BOTTOM_MIN + 64 }]}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}

      <SettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  topBar: {
    height: TOP_BAR,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  gear: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  gearText: { color: colors.text, fontSize: 24 },
  camera: { overflow: 'hidden', backgroundColor: '#111' },
  flash: { backgroundColor: '#FFFFFF' },
  zoomRow: { position: 'absolute', left: 0, right: 0, bottom: 14, alignItems: 'center' },
  bottom: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    minHeight: BOTTOM_MIN,
  },
  shutterRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 32,
  },
  thumb: {
    width: 54,
    height: 54,
    borderRadius: 10,
    backgroundColor: colors.chip,
    overflow: 'hidden',
  },
  thumbImage: { width: '100%', height: '100%' },
  shutter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: colors.text },
  autoPill: {
    width: 54,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  autoPillOn: { backgroundColor: colors.chipActive },
  autoText: { color: colors.muted, fontSize: 12, fontWeight: '800' },
  autoTextOn: { color: '#1A1400' },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(30,30,30,0.92)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
  },
  toastText: { color: colors.text, fontSize: 14 },
  errorBox: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorText: { color: colors.text, fontSize: 15, textAlign: 'center' },
});

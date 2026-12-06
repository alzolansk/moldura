import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Image,
  Linking,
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
  type ReadyEvent,
} from '../../modules/moldura-camera';
import {
  CAPTURE_ROTATION,
  FrameTracker,
  type FlowOutput,
  type Orientation,
  PHOTO_H,
  type Rect,
  ShotFlow,
  analyzeScene,
  computeGuide,
  isLandscape,
  nextOrientation,
  orientCrop,
  toPhotoCrop,
  UI_ROTATION,
  viewerRect,
} from '../engine';
import { useSettings } from '../store';
import { AspectMenu } from './AspectMenu';
import { CenterMarks } from './CenterMarks';
import { FrameOverlay } from './FrameOverlay';
import { ReviewScreen } from './ReviewScreen';
import { Rotating } from './Rotating';
import { SettingsSheet } from './SettingsSheet';
import { ViewerOverlay } from './ViewerOverlay';
import { ZoomBar } from './ZoomBar';
import { colors, shadow } from './theme';

const BOTTOM_MIN = 196;

type Ui = {
  frame: Rect | null;
  viewer: Rect;
  tilt: number | null;
  flow: FlowOutput;
};

type ZoomInfo = ReadyEvent & { multiplier: number };

type Review = { path: string; preview: string; crop: Rect | null; orientation: Orientation };

const IDLE: FlowOutput = {
  phase: 'idle',
  countdown: null,
  message: 'Toque em ✦ para ler a cena',
  tone: 'muted',
  showFrame: false,
  label: null,
};

export function CameraScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const settings = useSettings();
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const cameraRef = useRef<MolduraCameraHandle>(null);
  const tracker = useRef(new FrameTracker()).current;
  const flow = useRef(new ShotFlow(tracker)).current;

  const [ui, setUi] = useState<Ui>(() => ({ frame: null, viewer: viewerRect(settings.aspect), tilt: null, flow: IDLE }));
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [thumb, setThumb] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [zoomInfo, setZoomInfo] = useState<ZoomInfo | null>(null);
  const [zoom, setZoom] = useState<number | undefined>(undefined);
  const [developing, setDeveloping] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [orientation, setOrientation] = useState<Orientation>('portrait');
  const orientationRef = useRef<Orientation>('portrait');
  const flash = useRef(new Animated.Value(0)).current;

  const zoomRef = useRef<number | undefined>(undefined);
  zoomRef.current = zoom;
  const zoomInfoRef = useRef<ZoomInfo | null>(null);
  zoomInfoRef.current = zoomInfo;
  const lastT = useRef(0);
  const lastFrame = useRef<Rect | null>(null);
  const lastPhase = useRef(flow.phase);
  const capturing = useRef(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Visor 3:4 com a largura toda, deixando espaço para os controles embaixo.
  const maxCamH = height - insets.top - insets.bottom - BOTTOM_MIN;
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
    flow.cancel(lastT.current);
    lastFrame.current = null;
    setUi({ frame: null, viewer: viewerRect(settings.aspect), tilt: null, flow: IDLE });
  }, [settings.mode, settings.aspect, flow]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2000);
  }, []);

  const capture = useCallback(async () => {
    if (capturing.current || !cameraRef.current) return;
    capturing.current = true;
    flow.capturing(lastT.current);
    const crop = lastFrame.current;
    const shotOrientation = orientationRef.current;
    setDeveloping(true);
    Animated.sequence([
      Animated.timing(flash, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(flash, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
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
      setUi((u) => ({ ...u, frame: null, flow: { ...IDLE, message: 'Toque em ↻ para ler outra cena' } }));
    }
  }, [flash, flow, showToast]);

  const onScene = useCallback(
    (raw: RawScene) => {
      lastT.current = raw.t;
      const s = settingsRef.current;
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
        ? Math.min(zi.maxZoom ?? 10, Math.max(...zi.zoomOptions.map((o) => o.factor), (zi.minZoom ?? 1) * 3))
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
      if (fo.zoomTo != null) setZoom(fo.zoomTo);
      if (s.haptics) {
        if (fo.phase === 'locked' && lastPhase.current !== 'locked') MolduraCamera.haptic('success');
        if (fo.phase === 'targeting' && lastPhase.current === 'scanning') MolduraCamera.haptic('light');
      }
      lastPhase.current = fo.phase;
      if (fo.capture) void capture();

      setUi({ frame: fo.showFrame ? out.frame : null, viewer: out.viewer, tilt: scene.tilt, flow: fo });
    },
    [tracker, flow, capture, showToast]
  );

  const onScanButton = useCallback(() => {
    if (flow.phase === 'idle') {
      flow.startScan(lastT.current);
      if (settingsRef.current.haptics) MolduraCamera.haptic('light');
    } else if (flow.phase !== 'capturing') {
      flow.cancel(lastT.current);
      setUi((u) => ({ ...u, frame: null, flow: IDLE }));
    }
  }, [flow]);

  const onSave = useCallback(
    async (look: string) => {
      if (!review) return;
      const s = settingsRef.current;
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

  const phase = ui.flow.phase;
  const scanIcon = phase === 'idle' ? (flow.hasShot ? '↻' : '✦') : '✕';
  const toneColor = ui.flow.tone === 'green' ? colors.green : ui.flow.tone === 'yellow' ? colors.yellow : colors.muted;
  const deg = UI_ROTATION[orientation];
  const landscape = isLandscape(orientation);

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={[styles.camera, { width: camW, height: camH }]}>
        <MolduraCameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          active={appActive && !settingsOpen && !review}
          analysisRate={8}
          zoomFactor={zoom}
          onScene={(e) => onScene(e.nativeEvent)}
          onReady={(e) => {
            const r = e.nativeEvent;
            setCameraError(null);
            const options = r.zoomOptions ?? [];
            const multiplier =
              r.displayMultiplier ?? (options.length > 0 ? options[0].display / options[0].factor : 1);
            setZoomInfo({ ...r, zoomOptions: options, multiplier });
            if (typeof r.zoom === 'number') setZoom(r.zoom);
          }}
          onCameraError={(e) => setCameraError(e.nativeEvent.message)}
        />
        <ViewerOverlay viewer={ui.viewer} unit={unit} grid={settings.grid} />
        <FrameOverlay
          frame={ui.frame}
          label={ui.flow.label}
          unit={unit}
          orientation={orientation}
          bounds={{ w: camW, h: camH }}
        />
        <Rotating deg={deg} pointerEvents="none" style={StyleSheet.absoluteFill}>
          <CenterMarks
            phase={phase}
            countdown={ui.flow.countdown}
            tilt={ui.tilt}
            label={ui.flow.label}
            developing={developing}
          />
        </Rotating>
        {landscape && (
          // Deitado, a mensagem corre pela borda do visor que fica embaixo para quem segura.
          <View
            pointerEvents="none"
            style={[
              styles.sideStatus,
              {
                width: camH - 40,
                left: (camW - (camH - 40)) / 2,
                top: camH / 2 - 15,
                transform: [
                  { translateX: (orientation === 'landscapeLeft' ? -1 : 1) * (camW / 2 - 26) },
                  { rotate: `${deg}deg` },
                ],
              },
            ]}
          >
            <Text numberOfLines={1} style={[styles.sideStatusText, { color: toneColor }]}>
              {ui.flow.detail ? `${ui.flow.message} · ${ui.flow.detail}` : ui.flow.message}
            </Text>
          </View>
        )}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flash, { opacity: flash }]} />
        {cameraError && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{cameraError}</Text>
          </View>
        )}

        <View style={styles.topBar} pointerEvents="box-none">
          <AspectMenu
            orientation={orientation}
            aspect={settings.aspect}
            grid={settings.grid}
            onAspect={(aspect) => settings.set({ aspect })}
            onGrid={(grid) => settings.set({ grid })}
          />
          <Pressable onPress={() => setSettingsOpen(true)} hitSlop={10} style={styles.gear}>
            <Rotating deg={deg}>
              <Text style={styles.gearText}>⚙︎</Text>
            </Rotating>
          </Pressable>
        </View>
      </View>

      <View style={styles.bottom}>
        <View style={styles.statusBox}>
          <Text numberOfLines={1} style={[styles.status, { color: toneColor }]}>
            {landscape ? ' ' : ui.flow.message}
          </Text>
          {!landscape && ui.flow.detail ? (
            <Text numberOfLines={1} style={styles.statusDetail}>
              {ui.flow.detail}
            </Text>
          ) : null}
        </View>

        <View style={styles.zoomRow}>
          {zoomInfo && (
            <ZoomBar
              options={zoomInfo.zoomOptions}
              zoom={zoom ?? 1}
              multiplier={zoomInfo.multiplier}
              deg={deg}
              onChange={(f) => {
                setZoom(f);
                if (settings.haptics) MolduraCamera.haptic('light');
              }}
            />
          )}
        </View>

        <View style={styles.controls}>
          <Pressable
            style={styles.thumb}
            onPress={() => {
              void Linking.openURL('photos-redirect://').catch(() => showToast('Não abriu a galeria'));
            }}
          >
            {thumb ? (
              <Rotating deg={deg} style={styles.thumbImage}>
                <Image source={{ uri: thumb }} style={styles.thumbImage} />
              </Rotating>
            ) : null}
          </Pressable>

          <Pressable
            onPress={() => void capture()}
            style={({ pressed }) => [
              styles.shutter,
              phase === 'locked' && { borderColor: colors.green },
              pressed && { transform: [{ scale: 0.94 }] },
            ]}
          >
            <View style={styles.shutterInner} />
          </Pressable>

          <Pressable onPress={onScanButton} hitSlop={8} style={styles.scan}>
            <Rotating deg={deg}>
              <Text style={[styles.scanText, scanIcon === '✕' && styles.scanCancel]}>{scanIcon}</Text>
            </Rotating>
          </Pressable>
        </View>
      </View>

      {toast && (
        <View pointerEvents="none" style={[styles.toast, { top: insets.top + camH - 56 }]}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}

      {review && (
        <ReviewScreen
          path={review.path}
          preview={review.preview}
          insets={insets}
          onSave={onSave}
          onDelete={onDelete}
        />
      )}

      <SettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  camera: { overflow: 'hidden', backgroundColor: '#111' },
  flash: { backgroundColor: '#FFFFFF' },
  topBar: {
    position: 'absolute',
    top: 10,
    left: 14,
    right: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    zIndex: 10,
  },
  gear: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  gearText: { color: colors.text, fontSize: 20, ...shadow },
  bottom: {
    flex: 1,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    minHeight: BOTTOM_MIN,
  },
  statusBox: { alignItems: 'center', minHeight: 36, justifyContent: 'center' },
  status: { fontSize: 13, fontWeight: '600', paddingHorizontal: 24 },
  statusDetail: { fontSize: 12, color: 'rgba(255,255,255,0.7)', marginTop: 3, paddingHorizontal: 24 },
  sideStatus: { position: 'absolute', height: 30, alignItems: 'center', justifyContent: 'center' },
  sideStatusText: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  zoomRow: { height: 40, justifyContent: 'center' },
  controls: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 36,
  },
  thumb: {
    width: 46,
    height: 46,
    borderRadius: 8,
    backgroundColor: '#1C1C1E',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  thumbImage: { width: '100%', height: '100%' },
  shutter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 4,
    borderColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.text },
  scan: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#1C1C1E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanText: { color: colors.yellow, fontSize: 20, fontWeight: '700' },
  scanCancel: { color: colors.text, fontSize: 16 },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(20,20,20,0.9)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
  },
  toastText: { color: colors.text, fontSize: 13 },
  errorBox: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorText: { color: colors.text, fontSize: 15, textAlign: 'center' },
});

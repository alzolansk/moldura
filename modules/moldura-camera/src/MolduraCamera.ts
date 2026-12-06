import { requireNativeModule, requireNativeView } from 'expo';
import type { ComponentType, Ref } from 'react';
import type { NativeSyntheticEvent, ViewProps } from 'react-native';

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export type Permissions = {
  camera: PermissionState;
  photos: PermissionState;
};

/** Leitura da cena que o Swift manda algumas vezes por segundo. */
export type RawScene = {
  /** Mapa de calor da saliência, heatSize x heatSize, linha a linha, de cima para baixo. */
  heat: number[];
  heatSize: number;
  /** Caixas dos objetos salientes [x, y, w, h], normalizadas 0..1, origem em cima à esquerda. */
  boxes: number[][];
  /** Pessoas detectadas [x, y, w, h], mesmo formato das caixas. */
  people?: number[][];
  /** Animais detectados [x, y, w, h]. */
  animals?: number[][];
  /** Brilho (maior canal, 0..1) do ponto mais claro de cada célula, heatSize x heatSize. */
  bright?: number[];
  /** Velocidade de giro do celular (rad/s). Perto de zero = parado. */
  rot?: number;
  /** Ângulo do horizonte em graus, quando o Vision encontra um. */
  horizon?: number;
  /** Inclinação do celular em graus (positivo = girado no sentido horário). */
  roll?: number;
  /** Componente z da gravidade: perto de ±1 quando o celular está deitado. */
  gz?: number;
  /** O que o iPhone acha que é o assunto (identificadores em inglês do Vision), a cada ~0,5 s. */
  labels?: { id: string; confidence: number }[];
  /** Luz média da cena: luminância 0..1 e calor (vermelho menos azul, -1..1), a cada ~0,5 s. */
  light?: { lum: number; warmth: number };
  width: number;
  height: number;
  t: number;
};

export type CaptureOptions = {
  crop?: [number, number, number, number];
  saveCrop?: boolean;
  /** Guarda num arquivo temporário para o editor, em vez de salvar na galeria. */
  review?: boolean;
  /** Giro da foto salva (videoRotationAngle): 90 em pé, 0 ou 180 deitado. */
  rotation?: number;
};

export type CaptureResult = {
  /** Arquivo da foto inteira (só com review). */
  path?: string;
  /** Miniatura. */
  uri: string;
  width: number;
  height: number;
  savedCrop: boolean;
};

/** Um atalho de zoom: fator do dispositivo e o valor que o app Câmera mostraria (0,5 / 1 / 2 / 3 / 5). */
export type ZoomOption = { factor: number; display: number };

export type ReadyEvent = {
  zoomOptions: ZoomOption[];
  zoom: number;
  minZoom?: number;
  maxZoom?: number;
  /** Fator do dispositivo vezes isto dá o zoom mostrado (0,5 / 1 / 2…). */
  displayMultiplier?: number;
};

export type MolduraCameraHandle = {
  capturePhoto(options: CaptureOptions): Promise<CaptureResult>;
};

export type MolduraCameraViewProps = ViewProps & {
  ref?: Ref<MolduraCameraHandle>;
  active?: boolean;
  analysisRate?: number;
  /** Fator de zoom do dispositivo, um dos `ZoomOption.factor` recebidos no onReady. */
  zoomFactor?: number;
  onScene?: (event: NativeSyntheticEvent<RawScene>) => void;
  onReady?: (event: NativeSyntheticEvent<ReadyEvent>) => void;
  onCameraError?: (event: NativeSyntheticEvent<{ message: string }>) => void;
};

type NativeModuleShape = {
  getPermissions(): Promise<Permissions>;
  requestPermissions(): Promise<Permissions>;
  openAppSettings(): void;
  haptic(kind: 'success' | 'light' | 'medium'): void;
  loadSettings(): string | null;
  saveSettings(json: string): void;
  renderLooks(path: string, maxSide: number): Promise<Record<string, string>>;
  renderLook(path: string, look: string, maxSide: number): Promise<string>;
  saveEdited(
    path: string,
    look: string,
    crop: number[] | null,
    saveCrop: boolean
  ): Promise<{ uri: string; savedCrop: boolean }>;
  discardCapture(path: string): void;
};

export const MolduraCamera = requireNativeModule<NativeModuleShape>('MolduraCamera');

export const MolduraCameraView = requireNativeView(
  'MolduraCamera'
) as unknown as ComponentType<MolduraCameraViewProps>;

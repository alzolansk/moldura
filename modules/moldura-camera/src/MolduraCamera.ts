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
  /** Ângulo do horizonte em graus, quando o Vision encontra um. */
  horizon?: number;
  /** Inclinação do celular em graus (positivo = girado no sentido horário). */
  roll?: number;
  /** Componente z da gravidade: perto de ±1 quando o celular está deitado. */
  gz?: number;
  width: number;
  height: number;
  t: number;
};

export type CaptureOptions = {
  crop?: [number, number, number, number];
  saveCrop?: boolean;
};

export type CaptureResult = {
  uri: string;
  width: number;
  height: number;
  savedCrop: boolean;
};

export type MolduraCameraHandle = {
  capturePhoto(options: CaptureOptions): Promise<CaptureResult>;
};

export type MolduraCameraViewProps = ViewProps & {
  ref?: Ref<MolduraCameraHandle>;
  active?: boolean;
  analysisRate?: number;
  onScene?: (event: NativeSyntheticEvent<RawScene>) => void;
  onReady?: (event: NativeSyntheticEvent<Record<string, never>>) => void;
  onCameraError?: (event: NativeSyntheticEvent<{ message: string }>) => void;
};

type NativeModuleShape = {
  getPermissions(): Promise<Permissions>;
  requestPermissions(): Promise<Permissions>;
  openAppSettings(): void;
  haptic(kind: 'success' | 'light' | 'medium'): void;
  loadSettings(): string | null;
  saveSettings(json: string): void;
};

export const MolduraCamera = requireNativeModule<NativeModuleShape>('MolduraCamera');

export const MolduraCameraView = requireNativeView(
  'MolduraCamera'
) as unknown as ComponentType<MolduraCameraViewProps>;

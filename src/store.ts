import { create } from 'zustand';

import { type FlashMode, MolduraCamera } from '../modules/moldura-camera';
import { ASPECT_KEYS, type AspectKey, type CompositionMode, type Tolerance } from './engine';

export type Settings = {
  mode: CompositionMode;
  aspect: AspectKey;
  autoCapture: boolean;
  grid: boolean;
  haptics: boolean;
  tolerance: Tolerance;
  saveCrop: boolean;
  /** Linha de nível no visor. */
  level: boolean;
  /** Som do obturador (desligar só funciona onde o iOS permite). */
  shutterSound: boolean;
  flash: FlashMode;
};

export const DEFAULT_SETTINGS: Settings = {
  mode: 'auto',
  aspect: '3:4',
  autoCapture: true,
  grid: true,
  haptics: true,
  tolerance: 'media',
  saveCrop: false,
  level: true,
  shutterSound: true,
  flash: 'off',
};

function load(): Settings {
  try {
    const json = MolduraCamera.loadSettings();
    if (json) {
      const saved = { ...DEFAULT_SETTINGS, ...(JSON.parse(json) as Partial<Settings>) };
      // Proporções antigas (4:3, 3:2) voltam ao padrão.
      if (!ASPECT_KEYS.includes(saved.aspect)) saved.aspect = DEFAULT_SETTINGS.aspect;
      return saved;
    }
  } catch {
    // Ajustes corrompidos ou módulo ausente: volta ao padrão.
  }
  return DEFAULT_SETTINGS;
}

type SettingsStore = Settings & {
  set: (patch: Partial<Settings>) => void;
};

export const useSettings = create<SettingsStore>((setState, get) => ({
  ...load(),
  set: (patch) => {
    setState(patch);
    const { set: _ignored, ...settings } = { ...get(), ...patch };
    try {
      MolduraCamera.saveSettings(JSON.stringify(settings));
    } catch {
      // Sem persistência, segue só em memória.
    }
  },
}));

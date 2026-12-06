import { create } from 'zustand';

import { MolduraCamera } from '../modules/moldura-camera';
import type { AspectKey, CompositionMode, Tolerance } from './engine';

export type Settings = {
  mode: CompositionMode;
  aspect: AspectKey;
  autoCapture: boolean;
  grid: boolean;
  haptics: boolean;
  tolerance: Tolerance;
  saveCrop: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  mode: 'auto',
  aspect: '4:3',
  autoCapture: true,
  grid: true,
  haptics: true,
  tolerance: 'media',
  saveCrop: false,
};

function load(): Settings {
  try {
    const json = MolduraCamera.loadSettings();
    if (json) return { ...DEFAULT_SETTINGS, ...(JSON.parse(json) as Partial<Settings>) };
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

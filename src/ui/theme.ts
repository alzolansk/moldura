import { Platform, type TextStyle } from 'react-native';

/** Cores no padrão do sistema: amarelo só para ativo e foco, o resto em branco e cinza com opacidade. */
export const colors = {
  bg: '#000000',
  text: '#FFFFFF',
  secondary: 'rgba(235,235,245,0.6)',
  tertiary: 'rgba(235,235,245,0.3)',
  hairline: 'rgba(84,84,88,0.65)',
  yellow: '#FFD60A',
  green: '#30D158',
  red: '#FF453A',
  /** Fundo das células nas listas agrupadas (Ajustes). */
  cell: '#1C1C1E',
  cellPressed: '#2C2C2E',
  /** Fundo do vidro quando não há Liquid Glass (blur por baixo). */
  glassTint: 'rgba(30,30,32,0.42)',
  glassBorder: 'rgba(255,255,255,0.14)',
  scrim: 'rgba(0,0,0,0.38)',
  mask: 'rgba(0,0,0,0.55)',
};

/** Números tabulares para zoom, contagem e leitura de exposição. */
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

export const shadow: TextStyle = {
  textShadowColor: 'rgba(0,0,0,0.45)',
  textShadowOffset: { width: 0, height: 0.5 },
  textShadowRadius: 2,
};

/** Fonte do sistema (SF Pro no iPhone). */
export const font = Platform.select({ ios: undefined, default: '-apple-system, system-ui, sans-serif' });

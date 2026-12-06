// Só para o preview no navegador (npm run preview): troca a câmera do iPhone por um caso do benchmark.
// A cena (mapas, caixas, rótulos, posição do celular) vem de bench/casos.json; a foto, da URL.
import { useEffect, useEffectEvent, useImperativeHandle, useState } from 'react';
import { Image, type LayoutChangeEvent, View } from 'react-native';

import type { MolduraCameraViewProps, Permissions, RawScene } from '../MolduraCamera.types';

type Caso = { id: string; cena: RawScene & { labels?: { id: string; confidence: number }[] } };

const { casos } = require('../../../../bench/casos.json') as { casos: Caso[] };

const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
const caso = casos.find((c) => c.id === params.get('caso')) ?? null;
/** Foto mostrada atrás da interface, como ela foi tirada (o preview gira quando o celular estava deitado). */
const foto = params.get('foto') ?? (caso ? `fotos/${caso.id}.jpg` : '');
/** Troca a inclinação do caso, por exemplo para ver a cena já nivelada. */
const rollParam = params.get('roll');
const roll = rollParam != null ? Number(rollParam) : (caso?.cena.roll ?? 0);
/** Com o celular deitado, a tela (sempre em pé) vê a foto girada. */
const giro = roll < -45 ? 90 : roll > 45 ? -90 : 0;
const auto = params.get('auto') === '1';

export const MolduraCamera = {
  getPermissions: async (): Promise<Permissions> => ({ camera: 'granted', photos: 'granted' }),
  requestPermissions: async (): Promise<Permissions> => ({ camera: 'granted', photos: 'granted' }),
  openAppSettings() {},
  haptic() {},
  loadSettings: () => JSON.stringify({ autoCapture: auto }),
  saveSettings() {},
  renderLooks: async () => ({ natural: foto }),
  renderLook: async () => foto,
  saveEdited: async () => ({ uri: foto, savedCrop: false }),
  discardCapture() {},
};

export function MolduraCameraView({ ref, style, onScene, onReady, exposureBias }: MolduraCameraViewProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const emitScene = useEffectEvent((t: number) => {
    // Exposição simulada, para a leitura no topo do visor aparecer nos prints.
    const exposure = { iso: 125, duration: 1 / 120, bias: exposureBias ?? 0 };
    onScene?.({ nativeEvent: { ...caso!.cena, roll, t, exposure } } as never);
  });
  const emitReady = useEffectEvent(() => {
    onReady?.({
      nativeEvent: {
        zoomOptions: [
          { factor: 1, display: 0.5 },
          { factor: 2, display: 1 },
          { factor: 4, display: 2 },
          { factor: 10, display: 5 },
        ],
        zoom: 2,
        minZoom: 1,
        maxZoom: 30,
        displayMultiplier: 0.5,
        hasFlash: true,
        minExposureBias: -8,
        maxExposureBias: 8,
        canMuteShutter: true,
      },
    } as never);
  });

  useImperativeHandle(ref, () => ({
    capturePhoto: async () => ({ path: foto, uri: foto, width: 3024, height: 4032, savedCrop: false }),
    focusAt: async () => {},
  }));

  useEffect(() => {
    emitReady();
    if (!caso) return;
    let t = 0;
    const id = setInterval(() => {
      t += 125;
      emitScene(t);
    }, 125);
    return () => clearInterval(id);
  }, []);

  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const { w, h } = size;
  const img =
    giro === 0
      ? { left: 0, top: 0, width: w, height: h }
      : { left: (w - h) / 2, top: (h - w) / 2, width: h, height: w, transform: [{ rotate: `${giro}deg` }] };

  return (
    <View style={[style, { overflow: 'hidden', backgroundColor: '#222' }]} onLayout={onLayout}>
      {foto && w > 0 ? (
        <Image source={{ uri: foto }} style={[{ position: 'absolute' }, img]} resizeMode="cover" />
      ) : null}
    </View>
  );
}

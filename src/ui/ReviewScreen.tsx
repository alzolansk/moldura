import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { MolduraCamera } from '../../modules/moldura-camera';
import { PHOTO_H } from '../engine';
import { colors } from './theme';

export const LOOKS: { id: string; name: string }[] = [
  { id: 'natural', name: 'Natural' },
  { id: 'vivido', name: 'Vívido' },
  { id: 'dourado', name: 'Dourado' },
  { id: 'quente', name: 'Quente' },
  { id: 'frio', name: 'Frio' },
  { id: 'suave', name: 'Suave' },
  { id: 'filme', name: 'Filme' },
  { id: 'arquivo', name: 'Arquivo' },
  { id: 'pb', name: 'P&B' },
];

type Props = {
  path: string;
  preview: string;
  insets: { top: number; bottom: number };
  onSave: (look: string) => Promise<void>;
  onDelete: () => void;
};

/** Editor depois da foto: escolhe um estilo e salva na galeria, ou apaga. */
export function ReviewScreen({ path, preview, insets, onSave, onDelete }: Props) {
  const { width } = useWindowDimensions();
  const [look, setLook] = useState('natural');
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [large, setLarge] = useState<Record<string, string>>({ natural: preview });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    MolduraCamera.renderLooks(path, 220)
      .then((t) => alive && setThumbs(t))
      .catch(() => {});
    MolduraCamera.renderLook(path, 'natural', 1440)
      .then((u) => alive && setLarge((m) => ({ ...m, natural: u })))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [path]);

  const choose = (id: string) => {
    setLook(id);
    if (!large[id]) {
      MolduraCamera.renderLook(path, id, 1440)
        .then((u) => setLarge((m) => ({ ...m, [id]: u })))
        .catch(() => {});
    }
  };

  const imgW = width - 32;
  const imgH = imgW * PHOTO_H;
  const shown = large[look] ?? thumbs[look] ?? large.natural;

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
      <View style={[styles.photoBox, { width: imgW, height: imgH }]}>
        <Image source={{ uri: shown }} style={styles.photo} resizeMode="contain" />
        {!large[look] && (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.text} />
          </View>
        )}
      </View>

      <View style={styles.tabs}>
        <View style={styles.tabActive}>
          <Text style={styles.tabText}>Estilos</Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.looks}>
        {LOOKS.map((l) => {
          const active = l.id === look;
          return (
            <Pressable key={l.id} onPress={() => choose(l.id)} style={styles.look}>
              <View style={[styles.lookThumb, active && styles.lookThumbActive]}>
                {thumbs[l.id] ? <Image source={{ uri: thumbs[l.id] }} style={styles.photo} /> : null}
              </View>
              <Text style={[styles.lookName, active && { color: colors.yellow }]}>{l.name.toUpperCase()}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.actions}>
        <Pressable onPress={onDelete} hitSlop={10} disabled={saving}>
          <Text style={styles.delete}>Apagar</Text>
        </Pressable>
        <Pressable
          disabled={saving}
          onPress={async () => {
            setSaving(true);
            try {
              await onSave(look);
            } finally {
              setSaving(false);
            }
          }}
          style={styles.save}
        >
          {saving ? <ActivityIndicator color="#1A1400" /> : <Text style={styles.saveText}>✓ Salvar</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, alignItems: 'center' },
  photoBox: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.85)', overflow: 'hidden', backgroundColor: '#111' },
  photo: { width: '100%', height: '100%' },
  loading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: { flexDirection: 'row', marginTop: 14 },
  tabActive: { backgroundColor: '#2C2C2E', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6 },
  tabText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  looks: { paddingHorizontal: 16, gap: 10, paddingTop: 14 },
  look: { alignItems: 'center', gap: 6 },
  lookThumb: {
    width: 62,
    height: 82,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#1C1C1E',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  lookThumbActive: { borderColor: colors.yellow },
  lookName: { color: colors.muted, fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  actions: {
    marginTop: 'auto',
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 6,
  },
  delete: { color: colors.text, fontSize: 16 },
  save: {
    minWidth: 112,
    alignItems: 'center',
    backgroundColor: colors.yellow,
    borderRadius: 22,
    paddingHorizontal: 22,
    paddingVertical: 11,
  },
  saveText: { color: '#1A1400', fontSize: 16, fontWeight: '700' },
});

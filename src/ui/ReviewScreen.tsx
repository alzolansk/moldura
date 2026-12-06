import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { MolduraCamera } from '../../modules/moldura-camera';
import { PHOTO_H } from '../engine';
import { Icon } from './kit/Icon';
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

      <Text style={styles.section} accessibilityRole="header">
        ESTILOS
      </Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.looks}>
        {LOOKS.map((l) => {
          const active = l.id === look;
          return (
            <Pressable
              key={l.id}
              onPress={() => choose(l.id)}
              style={styles.look}
              accessibilityRole="button"
              accessibilityLabel={`Estilo ${l.name}`}
              accessibilityState={{ selected: active }}
            >
              <View style={[styles.lookThumb, active && styles.lookThumbActive]}>
                {thumbs[l.id] ? <Image source={{ uri: thumbs[l.id] }} style={styles.photo} /> : null}
              </View>
              <Text style={[styles.lookName, active && { color: colors.yellow }]}>{l.name.toUpperCase()}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.actions}>
        <Pressable
          onPress={onDelete}
          hitSlop={10}
          disabled={saving}
          style={({ pressed }) => [styles.deleteButton, pressed && { opacity: 0.6 }]}
          accessibilityRole="button"
          accessibilityLabel="Apagar a foto"
        >
          <Icon name="trash" size={18} color={colors.red} />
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
          style={({ pressed }) => [styles.save, pressed && { opacity: 0.8 }]}
          accessibilityRole="button"
          accessibilityLabel={`Salvar com o estilo ${LOOKS.find((l) => l.id === look)?.name ?? ''}`}
          accessibilityState={{ busy: saving }}
        >
          {saving ? (
            <ActivityIndicator color="#000" />
          ) : (
            <>
              <Icon name="check" size={16} color="#000" />
              <Text style={styles.saveText}>Salvar</Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bg,
    alignItems: 'center',
  },
  photoBox: { borderRadius: 12, overflow: 'hidden', backgroundColor: colors.cell },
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
  section: { color: colors.secondary, fontSize: 12, fontWeight: '600', letterSpacing: 0.8, marginTop: 18 },
  looks: { paddingHorizontal: 16, gap: 10, paddingTop: 12 },
  look: { alignItems: 'center', gap: 6 },
  lookThumb: {
    width: 62,
    height: 82,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: colors.cell,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  lookThumbActive: { borderColor: colors.yellow },
  lookName: { color: colors.secondary, fontSize: 10, fontWeight: '600', letterSpacing: 0.5 },
  actions: {
    marginTop: 'auto',
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 6,
  },
  deleteButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10 },
  delete: { color: colors.red, fontSize: 17 },
  save: {
    minWidth: 112,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.yellow,
    borderRadius: 22,
    paddingHorizontal: 22,
    height: 44,
  },
  saveText: { color: '#000', fontSize: 17, fontWeight: '600' },
});

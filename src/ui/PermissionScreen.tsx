import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MolduraCamera, type Permissions } from '../../modules/moldura-camera';
import { colors } from './theme';

type Props = { permissions: Permissions; onChange: (p: Permissions) => void };

export function PermissionScreen({ permissions, onChange }: Props) {
  const denied = permissions.camera === 'denied';

  const ask = async () => {
    if (denied) {
      MolduraCamera.openAppSettings();
      return;
    }
    onChange(await MolduraCamera.requestPermissions());
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Moldura</Text>
      <Text style={styles.body}>
        O app precisa da câmera para ler a cena e sugerir o enquadramento, e da galeria para salvar as fotos. Tudo
        acontece no iPhone: nenhuma imagem sai do aparelho.
      </Text>
      <Pressable style={styles.button} onPress={ask}>
        <Text style={styles.buttonText}>{denied ? 'Abrir Ajustes do iPhone' : 'Permitir câmera e galeria'}</Text>
      </Pressable>
      {denied && <Text style={styles.hint}>A câmera foi negada antes. Ative em Ajustes e volte para o app.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: 32 },
  title: { color: colors.text, fontSize: 34, fontWeight: '800', marginBottom: 16 },
  body: { color: colors.muted, fontSize: 16, lineHeight: 23, marginBottom: 32 },
  button: { backgroundColor: colors.chipActive, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  buttonText: { color: '#1A1400', fontSize: 17, fontWeight: '700' },
  hint: { color: colors.muted, fontSize: 13, marginTop: 16, textAlign: 'center' },
});

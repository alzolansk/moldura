import { ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MolduraCamera, type PermissionState, type Permissions } from '../../modules/moldura-camera';
import { Row, Section } from './kit/Grouped';
import { colors } from './theme';

type Props = { permissions: Permissions; onChange: (p: Permissions) => void };

const STATUS: Record<PermissionState, string> = { granted: 'Permitida', denied: 'Negada', undetermined: 'Não pedida' };

/** Permissões em lista agrupada, como o app Ajustes. */
export function PermissionScreen({ permissions, onChange }: Props) {
  const insets = useSafeAreaInsets();
  const denied = permissions.camera === 'denied';

  const ask = async () => {
    if (denied) {
      MolduraCamera.openAppSettings();
      return;
    }
    onChange(await MolduraCamera.requestPermissions());
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.body, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 }]}
    >
      <Text style={styles.title} accessibilityRole="header">
        Moldura
      </Text>
      <Text style={styles.lead}>
        Para ler a cena e sugerir o enquadramento, o app precisa da câmera. Para salvar as fotos, da galeria.
      </Text>

      <Section header="Acesso" footer="Tudo acontece no iPhone: nenhuma imagem sai do aparelho.">
        <Row label="Câmera" icon="camera" iconBg="#636366" value={STATUS[permissions.camera]} />
        <Row label="Fotos" icon="photos" iconBg="#FF9F0A" value={STATUS[permissions.photos]} />
      </Section>

      <Section footer={denied ? 'A câmera foi negada antes. Ative em Ajustes e volte para o app.' : undefined}>
        <Row
          label={denied ? 'Abrir Ajustes do iPhone' : 'Permitir câmera e galeria'}
          tint={colors.yellow}
          onPress={() => void ask()}
          chevron={denied}
        />
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 16 },
  title: { color: colors.text, fontSize: 34, fontWeight: '700', marginLeft: 4, marginBottom: 8 },
  lead: { color: colors.secondary, fontSize: 15, lineHeight: 21, marginLeft: 4, marginRight: 8, marginBottom: 28 },
});

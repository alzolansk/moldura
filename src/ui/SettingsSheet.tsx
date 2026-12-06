import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CompositionMode, Tolerance } from '../engine';
import { useSettings } from '../store';
import { Chips } from './Chips';
import { colors } from './theme';

type Props = { visible: boolean; onClose: () => void };

export function SettingsSheet({ visible, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const s = useSettings();

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.container, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.header}>
          <Text style={styles.title}>Ajustes</Text>
          <Pressable onPress={onClose} hitSlop={10}>
            <Text style={styles.done}>OK</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          <Row label="Composição" hint="Automático escolhe Centro em cenas simétricas e Terços nas outras.">
            <Chips<CompositionMode>
              options={[
                { value: 'auto', label: 'Automático' },
                { value: 'thirds', label: 'Terços' },
                { value: 'center', label: 'Centro' },
              ]}
              value={s.mode}
              onChange={(mode) => s.set({ mode })}
            />
          </Row>
          <Row label="Sensibilidade do encaixe" hint="Alta pede um encaixe mais preciso antes de fotografar.">
            <Chips<Tolerance>
              options={[
                { value: 'baixa', label: 'Baixa' },
                { value: 'media', label: 'Média' },
                { value: 'alta', label: 'Alta' },
              ]}
              value={s.tolerance}
              onChange={(tolerance) => s.set({ tolerance })}
            />
          </Row>
          <SwitchRow
            label="Captura automática"
            hint="Tira a foto sozinha quando o frame trava."
            value={s.autoCapture}
            onChange={(autoCapture) => s.set({ autoCapture })}
          />
          <SwitchRow label="Vibração" value={s.haptics} onChange={(haptics) => s.set({ haptics })} />
          <SwitchRow label="Grade de terços" value={s.grid} onChange={(grid) => s.set({ grid })} />
          <SwitchRow
            label="Salvar também o recorte"
            hint="Além da foto inteira, salva uma cópia recortada pelo frame."
            value={s.saveCrop}
            onChange={(saveCrop) => s.set({ saveCrop })}
          />
          <Text style={styles.footer}>
            Moldura v0.4. Tudo roda no iPhone: nenhuma foto sai do aparelho. Toque em ✦ para ler a cena e siga o alvo amarelo.
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <View style={{ marginTop: 10 }}>{children}</View>
    </View>
  );
}

function SwitchRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={[styles.row, styles.switchRow]}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={styles.label}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.fit }} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 10,
  },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  done: { color: colors.chipActive, fontSize: 17, fontWeight: '600' },
  body: { paddingHorizontal: 20, paddingBottom: 24 },
  row: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.15)',
  },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  label: { color: colors.text, fontSize: 16, fontWeight: '500' },
  hint: { color: colors.muted, fontSize: 13, marginTop: 3 },
  footer: { color: colors.muted, fontSize: 12, marginTop: 24, lineHeight: 18 },
});

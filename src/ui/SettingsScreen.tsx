import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CompositionMode, Tolerance } from '../engine';
import { useSettings } from '../store';
import { Row, Section, SwitchRow } from './kit/Grouped';
import { colors } from './theme';

type Props = { visible: boolean; onClose: () => void; canMuteShutter: boolean };

const MODES: { value: CompositionMode; label: string }[] = [
  { value: 'auto', label: 'Automático' },
  { value: 'thirds', label: 'Terços' },
  { value: 'center', label: 'Centro' },
];

const TOLERANCES: { value: Tolerance; label: string }[] = [
  { value: 'baixa', label: 'Baixa' },
  { value: 'media', label: 'Média' },
  { value: 'alta', label: 'Alta' },
];

/** Ajustes completos em lista agrupada, como o app Ajustes do iOS. */
export function SettingsScreen({ visible, onClose, canMuteShutter }: Props) {
  const insets = useSafeAreaInsets();
  const s = useSettings();

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.nav}>
          <Text style={styles.title} accessibilityRole="header">
            Ajustes
          </Text>
          <Pressable
            onPress={onClose}
            hitSlop={12}
            style={styles.done}
            accessibilityRole="button"
            accessibilityLabel="OK, fechar ajustes"
          >
            <Text style={styles.doneText}>OK</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
          <Section
            header="Composição"
            footer="Automático escolhe Centro em cenas simétricas e Terços nas outras. Também dá para trocar deslizando no visor."
          >
            {MODES.map((m) => (
              <Row
                key={m.value}
                label={m.label}
                checked={s.mode === m.value}
                onPress={() => s.set({ mode: m.value })}
              />
            ))}
          </Section>

          <Section header="Sensibilidade do encaixe" footer="Alta pede um encaixe mais preciso antes de fotografar.">
            {TOLERANCES.map((t) => (
              <Row
                key={t.value}
                label={t.label}
                checked={s.tolerance === t.value}
                onPress={() => s.set({ tolerance: t.value })}
              />
            ))}
          </Section>

          <Section
            header="Captura"
            footer="A captura automática tira a foto sozinha quando o frame encaixa e o iPhone fica parado por cerca de 1 segundo."
          >
            <SwitchRow
              label="Captura automática"
              icon="autoCaptureOn"
              iconBg="#FF9F0A"
              value={s.autoCapture}
              onChange={(autoCapture) => s.set({ autoCapture })}
            />
            <SwitchRow
              label="Salvar também o recorte"
              icon="crop"
              iconBg="#30B0C7"
              value={s.saveCrop}
              onChange={(saveCrop) => s.set({ saveCrop })}
            />
          </Section>

          <Section header="Visor">
            <SwitchRow label="Grade" icon="grid" iconBg="#8E8E93" value={s.grid} onChange={(grid) => s.set({ grid })} />
            <SwitchRow
              label="Nível"
              icon="level"
              iconBg="#34C759"
              value={s.level}
              onChange={(level) => s.set({ level })}
            />
          </Section>

          <Section
            header="Sons e vibração"
            footer={
              canMuteShutter ? undefined : 'Neste iPhone ou nesta região o iOS não deixa desligar o som do obturador.'
            }
          >
            <SwitchRow
              label="Vibração"
              icon="haptics"
              iconBg="#FF375F"
              value={s.haptics}
              onChange={(haptics) => s.set({ haptics })}
            />
            <SwitchRow
              label="Som do obturador"
              icon={s.shutterSound || !canMuteShutter ? 'soundOn' : 'soundOff'}
              iconBg="#5E5CE6"
              value={s.shutterSound || !canMuteShutter}
              disabled={!canMuteShutter}
              onChange={(shutterSound) => s.set({ shutterSound })}
            />
          </Section>

          <Text style={styles.footer}>Moldura v0.5. Tudo roda no iPhone: nenhuma foto sai do aparelho.</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  nav: { height: 56, alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.text, fontSize: 17, fontWeight: '600' },
  done: { position: 'absolute', right: 16, top: 0, bottom: 0, justifyContent: 'center' },
  doneText: { color: colors.yellow, fontSize: 17, fontWeight: '600' },
  body: { paddingHorizontal: 16, paddingTop: 12 },
  footer: { color: colors.secondary, fontSize: 13, textAlign: 'center', marginTop: 4 },
});

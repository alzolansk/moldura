import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme';
import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';

type Props = {
  text: string;
  icon?: IconName;
  iconColor?: string;
  color?: string;
  busy?: boolean;
  maxWidth?: number;
};

/** Os símbolos que o motor usa nas frases ("Toque em ✦") viram o mesmo ícone do botão. */
const INLINE: Record<string, IconName> = { '✦': 'read', '↻': 'reread' };

/** Chip de vidro de uma linha: rótulo do assunto, dicas, avisos e "Composição boa". */
export function GlassChip({ text, icon, iconColor, color = colors.text, busy, maxWidth }: Props) {
  const parts = text.split(/([✦↻])/).filter(Boolean);
  return (
    <Glass radius={14} clear style={[styles.chip, maxWidth != null && { maxWidth }]}>
      <View style={styles.row} accessible accessibilityRole="text" accessibilityLabel={text}>
        {busy ? <ActivityIndicator size="small" color={colors.text} style={styles.spinner} /> : null}
        {icon ? <Icon name={icon} size={14} color={iconColor ?? color} /> : null}
        <Text numberOfLines={1} style={[styles.text, { color }]}>
          {parts.map((p, i) =>
            INLINE[p] ? (
              <Text key={i}>
                {' '}
                <Icon name={INLINE[p]} size={12} color={colors.yellow} style={styles.inline} />{' '}
              </Text>
            ) : (
              p
            )
          )}
        </Text>
      </View>
    </Glass>
  );
}

const styles = StyleSheet.create({
  chip: { alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 28 },
  text: { fontSize: 13, fontWeight: '500', letterSpacing: -0.1, flexShrink: 1 },
  spinner: { transform: [{ scale: 0.7 }], marginLeft: -4, marginRight: -4 },
  inline: { marginBottom: -2 },
});

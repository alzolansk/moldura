import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { colors } from '../theme';
import { Icon, type IconName } from './Icon';

/** Seção de lista agrupada, como no app Ajustes: cabeçalho, células arredondadas e rodapé. */
export function Section({ header, footer, children }: { header?: string; footer?: string; children: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <View style={styles.section}>
      {header ? <Text style={styles.header}>{header.toUpperCase()}</Text> : null}
      <View style={styles.group}>
        {rows.map((r, i) => (
          <Fragment key={i}>
            {i > 0 ? <View style={styles.separator} /> : null}
            {r}
          </Fragment>
        ))}
      </View>
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

type RowProps = {
  label: string;
  icon?: IconName;
  iconBg?: string;
  value?: string;
  checked?: boolean;
  onPress?: () => void;
  tint?: string;
  chevron?: boolean;
};

export function Row({ label, icon, iconBg, value, checked, onPress, tint, chevron }: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && onPress && styles.rowPressed]}
      accessibilityRole={checked !== undefined ? 'radio' : onPress ? 'button' : 'text'}
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityState={checked !== undefined ? { checked } : undefined}
    >
      {icon ? (
        <View style={[styles.badge, { backgroundColor: iconBg ?? '#636366' }]}>
          <Icon name={icon} size={16} color="#fff" />
        </View>
      ) : null}
      <Text style={[styles.label, tint ? { color: tint } : null]}>{label}</Text>
      {value ? <Text style={styles.value}>{value}</Text> : null}
      {checked ? <Icon name="check" size={17} color={colors.yellow} /> : null}
      {chevron ? <Icon name="chevron" size={14} color={colors.tertiary} /> : null}
    </Pressable>
  );
}

export function SwitchRow({
  label,
  icon,
  iconBg,
  value,
  onChange,
  disabled,
}: {
  label: string;
  icon?: IconName;
  iconBg?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.row}>
      {icon ? (
        <View style={[styles.badge, { backgroundColor: iconBg ?? '#636366' }]}>
          <Icon name={icon} size={16} color="#fff" />
        </View>
      ) : null}
      <Text style={[styles.label, disabled && { color: colors.tertiary }]}>{label}</Text>
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 28 },
  header: { color: colors.secondary, fontSize: 13, marginLeft: 16, marginBottom: 7 },
  group: { backgroundColor: colors.cell, borderRadius: 12, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline, marginLeft: 16 },
  footer: { color: colors.secondary, fontSize: 13, lineHeight: 18, marginHorizontal: 16, marginTop: 7 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingHorizontal: 16, gap: 12 },
  rowPressed: { backgroundColor: colors.cellPressed },
  badge: { width: 29, height: 29, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, color: colors.text, fontSize: 17 },
  value: { color: colors.secondary, fontSize: 17 },
});

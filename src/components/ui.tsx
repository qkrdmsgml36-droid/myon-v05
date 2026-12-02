import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { C, F, R, shadow } from '../theme';

export function Card({
  children,
  style,
  tone = 'white',
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: 'white' | 'soft' | 'lav' | 'ink';
}) {
  const toneStyle: ViewStyle =
    tone === 'soft'
      ? { backgroundColor: C.greenSoft }
      : tone === 'lav'
        ? { backgroundColor: C.lav }
        : tone === 'ink'
          ? { backgroundColor: C.green }
          : { backgroundColor: C.card };
  return <View style={[styles.card, toneStyle, style]}>{children}</View>;
}

export function Screen({
  children,
  bottomInset = 0,
  header,
}: {
  children: React.ReactNode;
  bottomInset?: number;
  header?: React.ReactNode;
}) {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 8, paddingBottom: 28 + bottomInset }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {header}
      {children}
    </ScrollView>
  );
}

export function H1({ children }: { children: React.ReactNode }) {
  return <Text style={styles.h1}>{children}</Text>;
}

export function H2({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.h2, style]}>{children}</Text>;
}

export function Muted({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.muted, style]}>{children}</Text>;
}

export function Body({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.body, style]}>{children}</Text>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
  small = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const bg =
    variant === 'primary'
      ? C.green
      : variant === 'secondary'
        ? C.greenSoft
        : variant === 'danger'
          ? '#F6ECEC'
          : variant === 'gold'
            ? C.gold
            : 'transparent';
  const fg =
    variant === 'primary' || variant === 'gold'
      ? C.white
      : variant === 'danger'
        ? C.danger
        : C.green;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[styles.buttonText, small && { fontSize: 13 }, { color: fg }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline = false,
  maxLength,
  style,
}: {
  label?: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'phone-pad';
  multiline?: boolean;
  maxLength?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ marginBottom: 12 }, style]}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={C.placeholder}
        keyboardType={keyboardType}
        multiline={multiline}
        maxLength={maxLength}
        style={[styles.input, multiline && { height: 88, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  locked = false,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
  locked?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={[styles.chip, active && { backgroundColor: C.green, borderColor: C.green }]}
    >
      <Text style={[styles.chipText, active && { color: C.white }]}>
        {label}
        {locked ? '  🔒' : ''}
      </Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.chipRow}>{children}</View>;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.segmentItem, active && styles.segmentItemActive]}
          >
            <Text style={[styles.segmentText, active && { color: C.green, fontWeight: '700' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Row({
  label,
  value,
  onPress,
  right,
}: {
  label: string;
  value?: string;
  onPress?: () => void;
  right?: React.ReactNode;
}) {
  const content = (
    <>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowRight}>
        {value ? <Text style={styles.rowValue}>{value}</Text> : null}
        {right}
        {onPress ? <Text style={{ color: C.muted, marginLeft: 6 }}>›</Text> : null}
      </View>
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <Pressable onPress={onPress} style={styles.row} accessibilityRole="button">
      {content}
    </Pressable>
  );
}

export function ProPill({ label }: { label: string }) {
  return (
    <View style={styles.proPill}>
      <Text style={styles.proPillText}>{label}</Text>
    </View>
  );
}

export function Bonus({ text }: { text: string }) {
  return (
    <View style={styles.bonus}>
      <Text style={{ color: C.green, fontSize: 12, lineHeight: 18 }}>{text}</Text>
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: C.line, marginVertical: 12 }} />;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: R.card,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: C.line,
    ...shadow,
  },
  h1: { fontSize: F.h1, fontWeight: '800', color: C.ink, marginBottom: 6 },
  h2: { fontSize: F.h2, fontWeight: '700', color: C.ink, marginTop: 14, marginBottom: 8 },
  muted: { fontSize: F.small, color: C.muted, lineHeight: 19 },
  body: { fontSize: F.body, color: C.ink, lineHeight: 22 },
  button: {
    paddingVertical: 14,
    borderRadius: R.button,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    minHeight: 48,
  },
  buttonSmall: { paddingVertical: 9, minHeight: 38 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: C.ink, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#FEFFFD',
    fontSize: 15,
    color: C.ink,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: C.greenSoft,
    borderRadius: R.chip,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  chipText: { fontSize: 12.5, color: C.ink },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#F1F3EF',
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
  },
  segmentItem: { flex: 1, paddingVertical: 9, borderRadius: 11, alignItems: 'center' },
  segmentItemActive: { backgroundColor: C.white, ...shadow },
  segmentText: { fontSize: 13.5, color: C.muted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.line,
  },
  rowLabel: { fontSize: 15, color: C.ink, flexShrink: 1 },
  rowRight: { flexDirection: 'row', alignItems: 'center' },
  rowValue: { fontSize: 14, color: C.muted },
  proPill: {
    backgroundColor: C.lav,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  proPillText: { fontSize: 11, fontWeight: '700', color: C.lavDeep },
  bonus: { backgroundColor: C.greenSoft, borderRadius: 12, padding: 10, marginTop: 10 },
  empty: { paddingVertical: 22, alignItems: 'center' },
  emptyText: { color: C.muted, fontSize: 13, textAlign: 'center', lineHeight: 20 },
});

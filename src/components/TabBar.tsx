import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Translator } from '../i18n';
import { C } from '../theme';

export type TabKey = 'home' | 'care' | 'symptoms' | 'log' | 'daily' | 'settings';

const TABS: { key: TabKey; icon: string; label: Parameters<Translator>[0] }[] = [
  { key: 'home', icon: '🏡', label: 'tab.home' },
  { key: 'care', icon: '🌿', label: 'tab.care' },
  { key: 'symptoms', icon: '🔥', label: 'tab.symptoms' },
  { key: 'log', icon: '📖', label: 'tab.log' },
  { key: 'daily', icon: '🌷', label: 'tab.daily' },
  { key: 'settings', icon: '⚙️', label: 'tab.settings' },
];

export default function TabBar({
  active,
  onChange,
  t,
  bottomInset,
}: {
  active: TabKey;
  onChange: (tab: TabKey) => void;
  t: Translator;
  bottomInset: number;
}) {
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(bottomInset, 10) }]}>
      {TABS.map((tab) => {
        const selected = tab.key === active;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            style={styles.item}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={t(tab.label)}
          >
            <View style={[styles.iconWrap, selected && styles.iconWrapActive]}>
              <Text style={[styles.icon, selected && styles.iconActive]}>{tab.icon}</Text>
            </View>
            <Text style={[styles.label, selected && styles.labelActive]}>{t(tab.label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: C.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.line,
    paddingTop: 8,
    paddingHorizontal: 6,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  iconWrap: {
    width: 38,
    height: 26,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: { backgroundColor: C.greenSoft },
  icon: { fontSize: 17, opacity: 0.55 },
  iconActive: { opacity: 1 },
  label: { fontSize: 10.5, color: C.muted, marginTop: 2 },
  labelActive: { color: C.green, fontWeight: '700' },
});

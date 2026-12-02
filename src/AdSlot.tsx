import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Translator } from './i18n';
import { bannerFor, type AdPlacement } from './monetization';
import { C } from './theme';

/**
 * Ad slot — free users only, and only on Home / Log / Daily.
 *
 * The component's prop type is the closed list of allowed placements, so Care,
 * breathing, safety and the paywall cannot render an ad even by mistake. When the
 * store build provides an AdMob adapter the real banner appears here; in Expo Go a
 * quiet placeholder keeps the layout honest without faking a click.
 */
export default function AdSlot({
  placement,
  isPro,
  t,
  onPressUpgrade,
}: {
  placement: AdPlacement;
  isPro: boolean;
  t: Translator;
  onPressUpgrade: () => void;
}) {
  if (isPro) return null;

  const Banner = bannerFor(placement);

  return (
    <View style={styles.wrap} accessibilityRole="none">
      {Banner ? (
        <View style={styles.bannerShell}>
          <Banner style={styles.banner} />
        </View>
      ) : (
        <View style={styles.placeholder}>
          <Text style={styles.badge}>{t('ad.label')}</Text>
          <Text style={styles.body}>{t('ad.body')}</Text>
          <Pressable onPress={onPressUpgrade} accessibilityRole="button">
            <Text style={styles.link}>{t('ad.remove')}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 4, marginBottom: 4 },
  bannerShell: {
    height: 56,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#F1F3EF',
  },
  banner: { height: 56 },
  placeholder: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: C.line,
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#F7F6F2',
  },
  badge: {
    fontSize: 10,
    letterSpacing: 1.4,
    color: C.muted,
    fontWeight: '700',
    marginBottom: 4,
  },
  body: { fontSize: 11.5, color: C.muted, lineHeight: 16 },
  link: { fontSize: 11.5, color: C.green, marginTop: 6, fontWeight: '700' },
});

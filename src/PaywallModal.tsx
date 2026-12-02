import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { Lang, Translator } from './i18n';
import type { Plan, PlanId } from './monetization';
import { MONETIZATION_CONFIG } from './monetization.config';
import { C, formatPrice, R } from './theme';

export type PaywallProps = {
  visible: boolean;
  onClose: () => void;
  lang: Lang;
  t: Translator;
  plans: Plan[];
  isPro: boolean;
  simulated: boolean;
  reason?: string | null;
  onPurchase: (planId: PlanId) => Promise<boolean>;
  onRestore: () => Promise<boolean>;
};

function perLabel(t: Translator, plan: Plan): string {
  if (plan.period === 'year') return t('paywall.perYear');
  if (plan.period === 'month') return t('paywall.perMonth');
  return t('paywall.perWeek');
}

export default function PaywallModal(props: PaywallProps) {
  const { visible, onClose, lang, t, plans, simulated, reason } = props;
  const [selected, setSelected] = useState<PlanId>('annual');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const benefits = useMemo(
    () => [
      t('paywall.benefit1'),
      t('paywall.benefit2'),
      t('paywall.benefit3'),
      t('paywall.benefit4'),
      t('paywall.benefit5'),
    ],
    [t],
  );

  const chosen = plans.find((p) => p.id === selected) ?? plans[0];
  const priceText = chosen ? formatPrice(chosen.amount, chosen.currency, lang) + perLabel(t, chosen) : '';

  async function buy() {
    if (!chosen || busy) return;
    setBusy(true);
    setMessage(null);
    const ok = await props.onPurchase(chosen.id);
    setBusy(false);
    if (ok) {
      setMessage(t('paywall.success'));
      setTimeout(onClose, 1100);
    } else {
      setMessage(t('paywall.failed'));
    }
  }

  async function restore() {
    setBusy(true);
    const ok = await props.onRestore();
    setBusy(false);
    setMessage(ok ? t('paywall.success') : t('paywall.failed'));
    if (ok) setTimeout(onClose, 900);
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.topRow}>
            <Text style={styles.topTitle}>{t('paywall.title')}</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('paywall.close')} hitSlop={12}>
              <Text style={styles.close}>✕</Text>
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
            <Text style={styles.headline}>{t('paywall.headline')}</Text>
            <Text style={styles.sub}>{t('paywall.sub')}</Text>
            {reason ? <Text style={styles.reason}>{reason}</Text> : null}

            <View style={styles.benefits}>
              {benefits.map((b) => (
                <View key={b} style={styles.benefitRow}>
                  <Text style={styles.tick}>✓</Text>
                  <Text style={styles.benefitText}>{b}</Text>
                </View>
              ))}
            </View>

            {plans.map((plan) => {
              const active = plan.id === selected;
              const price = formatPrice(plan.amount, plan.currency, lang);
              return (
                <Pressable
                  key={plan.id}
                  onPress={() => {
                    setSelected(plan.id);
                    setMessage(null);
                  }}
                  style={[styles.plan, active && styles.planActive]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <View style={styles.planLeft}>
                    <View style={styles.planTitleRow}>
                      <Text style={[styles.planTitle, active && { color: C.greenDark }]}>
                        {plan.id === 'annual'
                          ? t('paywall.annual')
                          : plan.id === 'monthly'
                            ? t('paywall.monthly')
                            : t('paywall.weekly')}
                      </Text>
                      {plan.id === 'annual' ? (
                        <View style={styles.savePill}>
                          <Text style={styles.saveText}>
                            {t('paywall.save67').replace('67', String(plan.savings ?? 67))}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.planNote}>
                      {plan.trialDays > 0
                        ? t('paywall.trialNote', { price: price + perLabel(t, plan) })
                        : t('paywall.directNote')}
                    </Text>
                  </View>
                  <View style={styles.planRight}>
                    <Text style={[styles.planPrice, active && { color: C.greenDark }]}>
                      {price}
                      {perLabel(t, plan)}
                    </Text>
                    <View style={[styles.radio, active && styles.radioActive]}>
                      {active ? <View style={styles.radioDot} /> : null}
                    </View>
                  </View>
                </Pressable>
              );
            })}

            <Pressable
              onPress={buy}
              disabled={busy}
              style={[styles.cta, busy && { opacity: 0.7 }]}
              accessibilityRole="button"
            >
              {busy ? (
                <ActivityIndicator color={C.white} />
              ) : (
                <Text style={styles.ctaText}>
                  {chosen && chosen.trialDays > 0 ? t('paywall.ctaTrial') : t('paywall.cta')}
                </Text>
              )}
            </Pressable>
            <Text style={styles.ctaNote}>
              {chosen && chosen.trialDays > 0
                ? t('paywall.trialNote', { price: priceText })
                : t('paywall.directNote')}
            </Text>

            {message ? <Text style={styles.message}>{message}</Text> : null}
            {simulated ? <Text style={styles.devNote}>{t('paywall.devNote')}</Text> : null}

            <Text style={styles.freeKeeps}>{t('paywall.freeKeeps')}</Text>

            <View style={styles.links}>
              <Pressable onPress={restore} disabled={busy} accessibilityRole="button">
                <Text style={styles.link}>{t('paywall.restore')}</Text>
              </Pressable>
              <Pressable onPress={() => Linking.openURL(MONETIZATION_CONFIG.termsUrl).catch(() => {})}>
                <Text style={styles.link}>{t('paywall.terms')}</Text>
              </Pressable>
              <Pressable onPress={() => Linking.openURL(MONETIZATION_CONFIG.privacyUrl).catch(() => {})}>
                <Text style={styles.link}>{t('paywall.privacy')}</Text>
              </Pressable>
            </View>

            <Text style={styles.legal}>{t('paywall.legal')}</Text>

            <Pressable onPress={onClose} style={styles.notNow} accessibilityRole="button">
              <Text style={styles.notNowText}>{t('paywall.close')}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: C.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: C.bg,
    borderTopLeftRadius: R.sheet,
    borderTopRightRadius: R.sheet,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 22,
    maxHeight: '94%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.line,
    alignSelf: 'center',
    marginBottom: 10,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topTitle: { fontSize: 13, fontWeight: '700', color: C.green, letterSpacing: 1.2 },
  close: { fontSize: 18, color: C.muted, paddingHorizontal: 4 },
  headline: { fontSize: 24, fontWeight: '800', color: C.ink, marginTop: 6, lineHeight: 31 },
  sub: { fontSize: 14, color: C.muted, lineHeight: 21, marginTop: 8 },
  reason: {
    marginTop: 10,
    backgroundColor: C.lav,
    color: C.lavDeep,
    fontSize: 13,
    padding: 10,
    borderRadius: 12,
    overflow: 'hidden',
  },
  benefits: { marginTop: 14, marginBottom: 6, gap: 8 },
  benefitRow: { flexDirection: 'row', alignItems: 'flex-start' },
  tick: { color: C.green, fontWeight: '800', marginRight: 8, marginTop: 1 },
  benefitText: { flex: 1, fontSize: 14, color: C.ink, lineHeight: 20 },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderColor: C.line,
    backgroundColor: C.white,
    borderRadius: 16,
    padding: 14,
    marginTop: 10,
  },
  planActive: { borderColor: C.green, backgroundColor: '#F4F8F4' },
  planLeft: { flex: 1, paddingRight: 10 },
  planTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  planTitle: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  savePill: { backgroundColor: C.green, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  saveText: { color: C.white, fontSize: 11, fontWeight: '800' },
  planNote: { fontSize: 12, color: C.muted, marginTop: 4, lineHeight: 17 },
  planRight: { alignItems: 'flex-end' },
  planPrice: { fontSize: 15, fontWeight: '800', color: C.ink },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: C.line,
    marginTop: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: C.green },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.green },
  cta: {
    backgroundColor: C.green,
    borderRadius: R.button,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 16,
  },
  ctaText: { color: C.white, fontSize: 16, fontWeight: '800' },
  ctaNote: { textAlign: 'center', fontSize: 12, color: C.muted, marginTop: 7 },
  message: { textAlign: 'center', color: C.greenDark, fontSize: 13, marginTop: 10 },
  devNote: { textAlign: 'center', color: C.lavDeep, fontSize: 11.5, marginTop: 8 },
  freeKeeps: { fontSize: 12, color: C.muted, lineHeight: 18, marginTop: 14, textAlign: 'center' },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 14, flexWrap: 'wrap' },
  link: { fontSize: 12, color: C.green, textDecorationLine: 'underline' },
  legal: { fontSize: 10.5, color: C.muted, lineHeight: 15, marginTop: 12 },
  notNow: { alignItems: 'center', paddingVertical: 12, marginTop: 2 },
  notNowText: { fontSize: 13, color: C.muted },
});

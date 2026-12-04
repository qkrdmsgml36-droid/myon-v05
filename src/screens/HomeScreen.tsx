import React, { useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import AdSlot from '../AdSlot';
import { Body, Bonus, Button, Card, Empty, H2, Muted, ProPill, Screen } from '../components/ui';
import { useApp } from '../AppProviders';
import type { I18nKey } from '../i18n';
import { nowTime } from '../menopause';
import { daysUntil, nextPeriod, sortByDateDesc, today, uid, withinDays } from '../store';
import { C, formatDate, formatLongDate } from '../theme';
import type { TabKey } from '../components/TabBar';

export default function HomeScreen({
  onNavigate,
  onGoCare,
  onAddRecord,
}: {
  onNavigate: (tab: TabKey) => void;
  onGoCare: (segment: 'breath' | 'meds' | 'safety') => void;
  onAddRecord: () => void;
}) {
  const { data, lang, t, isPro, mutate, openPaywall, noteSaved } = useApp();
  const [flash, setFlash] = useState<string | null>(null);

  const stats = useMemo(() => {
    const breathToday = data.records.filter((r) => r.kind === 'breath' && r.date === today()).length;
    const medsToday = data.medicines.filter((m) =>
      data.records.some((r) => r.kind === 'med-taken' && r.date === today() && r.value === m.id),
    ).length;
    const checkedIn = data.safety.checkIns.includes(today());
    const lastPeriod = sortByDateDesc(data.records.filter((r) => r.kind === 'period'))[0];
    const predicted = lastPeriod ? nextPeriod(lastPeriod.date, data.settings.cycleDays) : null;
    const until = predicted ? daysUntil(predicted) : null;
    const hot = data.symptomLogs.filter((l) => l.symptomId === 'hot_flash' && withinDays(l.date, 7)).length;
    const appt = data.records
      .filter((r) => r.kind === 'hospital' && r.date >= today() && withinDays(r.date, 400))
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    const todayLook = data.dailyLooks.find((l) => l.date === today()) ?? sortByDateDesc(data.dailyLooks)[0];
    const careDone = [breathToday > 0, medsToday > 0 || data.medicines.length === 0, checkedIn].filter(Boolean).length;
    return { breathToday, medsToday, checkedIn, lastPeriod, predicted, until, hot, appt, todayLook, careDone };
  }, [data]);

  const recent = sortByDateDesc(data.records).slice(0, 3);

  const greetingKey: I18nKey =
    new Date().getHours() < 12
      ? 'home.greeting.morning'
      : new Date().getHours() < 18
        ? 'home.greeting.afternoon'
        : 'home.greeting.evening';

  async function quickCheckIn(symptomId: string, flashKey: I18nKey) {
    await mutate((current) => ({
      ...current,
      symptomLogs: [
        {
          id: uid(),
          date: today(),
          symptomId,
          intensity: 0,
          time: nowTime(),
          triggers: [],
          note: '',
          createdAt: new Date().toISOString(),
        },
        ...current.symptomLogs,
      ],
    }));
    setFlash(t(flashKey));
    noteSaved();
    setTimeout(() => setFlash(null), 1800);
  }

  return (
    <Screen bottomInset={24}>
      <View style={styles.topRow}>
        <View>
          <Text style={styles.brand}>{t('app.name')}</Text>
          <Text style={styles.brandSub}>{t('app.subtitle')}</Text>
        </View>
        {isPro ? <ProPill label={t('common.pro')} /> : null}
      </View>

      <Text style={styles.greeting}>{t(greetingKey)}</Text>
      <Text style={styles.date}>{formatLongDate(new Date(), lang)}</Text>

      <Card tone="soft" style={{ marginTop: 14 }}>
        {stats.lastPeriod && stats.until !== null ? (
          <>
            <Text style={styles.heroTitle}>
              {stats.until === 0
                ? t('home.heroPeriodToday')
                : t('home.heroPeriod', { days: Math.max(stats.until, 0) })}
            </Text>
            <Muted>{t('home.heroPeriodSub')}</Muted>
          </>
        ) : (
          <>
            <Text style={styles.heroTitle}>{t('home.heroEmptyTitle')}</Text>
            <Muted>{t('home.heroEmptyBody')}</Muted>
            <Button label={t('home.heroEmptyCta')} variant="secondary" onPress={onAddRecord} />
          </>
        )}
        <Muted style={{ marginTop: 10 }}>
          {t('home.summary', {
            records: data.records.length,
            looks: data.dailyLooks.length,
            meds: data.medicines.length,
          })}
        </Muted>
      </Card>

      <Card>
        <View style={styles.rowSpace}>
          <Text style={styles.cardTitle}>{t('home.careTitle')}</Text>
          <Text style={styles.progress}>{stats.careDone}/3</Text>
        </View>
        <CareRow
          label={t('home.careBreathing')}
          value={`${stats.breathToday}/3`}
          done={stats.breathToday >= 3}
          onPress={() => onGoCare('breath')}
        />
        <CareRow
          label={t('home.careMeds')}
          value={data.medicines.length ? `${stats.medsToday}/${data.medicines.length}` : '—'}
          done={data.medicines.length > 0 && stats.medsToday === data.medicines.length}
          onPress={() => onGoCare('meds')}
        />
        <CareRow
          label={t('home.careCheckin')}
          value={stats.checkedIn ? '✓' : '—'}
          done={stats.checkedIn}
          onPress={() => onGoCare('safety')}
          last
        />
      </Card>

      <Card>
        <Text style={styles.cardTitle}>{t('home.quickTitle')}</Text>
        <Muted style={{ marginBottom: 10 }}>
          {stats.hot > 0
            ? t('home.heroHotflashBody', { count: stats.hot })
            : t('home.heroHotflashNone')}
        </Muted>
        <View style={styles.quickRow}>
          <QuickChip
            icon="🔥"
            label={t('home.quickHotflash')}
            onPress={() => quickCheckIn('hot_flash', 'home.loggedHotflash')}
          />
          <QuickChip
            icon="🌙"
            label={t('home.quickWake')}
            onPress={() => quickCheckIn('night_waking', 'home.loggedSymptom')}
          />
          <QuickChip
            icon="💗"
            label={t('home.quickMoodSwing')}
            onPress={() => quickCheckIn('mood_swing', 'home.loggedSymptom')}
          />
        </View>
        {flash ? <Text style={styles.flash}>✓ {flash}</Text> : null}
        <Pressable onPress={() => onNavigate('symptoms')} hitSlop={6} style={{ marginTop: 10 }}>
          <Text style={styles.link}>{t('home.symptomCta')} ›</Text>
        </Pressable>
      </Card>

      <Card>
        <Text style={styles.cardTitle}>{t('home.nextAppt')}</Text>
        {stats.appt ? (
          <Body>
            {formatDate(stats.appt.date, lang)} · {stats.appt.title}
          </Body>
        ) : (
          <Muted>{t('home.noAppt')}</Muted>
        )}
      </Card>

      <View style={styles.rowSpace}>
        <H2>{t('home.recentTitle')}</H2>
        <Pressable onPress={() => onNavigate('log')} hitSlop={8}>
          <Text style={styles.link}>{t('common.seeAll')}</Text>
        </Pressable>
      </View>
      {recent.length === 0 ? (
        <Empty text={t('home.recentEmpty')} />
      ) : (
        recent.map((r) => (
          <Pressable key={r.id} onPress={() => onNavigate('log')}>
            <Card style={{ paddingVertical: 12 }}>
              <Text style={styles.smallDate}>{formatDate(r.date, lang)}</Text>
              <Text style={styles.recentTitle}>{r.title}</Text>
            </Card>
          </Pressable>
        ))
      )}

      <View style={styles.rowSpace}>
        <H2>{t('home.lookTitle')}</H2>
        <Pressable onPress={() => onNavigate('daily')} hitSlop={8}>
          <Text style={styles.link}>{t('common.seeAll')}</Text>
        </Pressable>
      </View>
      <Pressable onPress={() => onNavigate('daily')}>
        <Card style={{ padding: 10 }}>
          {stats.todayLook ? (
            <Image source={{ uri: stats.todayLook.photoUri }} style={styles.thumb} resizeMode="cover" />
          ) : (
            <View style={[styles.thumb, styles.thumbEmpty]}>
              <Text style={{ color: C.muted, fontSize: 12 }}>{t('home.lookEmpty')}</Text>
            </View>
          )}
        </Card>
      </Pressable>

      {!isPro ? (
        <Card tone="lav">
          <Text style={styles.cardTitle}>{t('home.proTitle')}</Text>
          <Muted style={{ marginTop: 4 }}>{t('home.proBody')}</Muted>
          <Button label={t('home.proCta')} variant="gold" onPress={() => openPaywall()} />
        </Card>
      ) : (
        <Bonus text={t('paywall.freeKeeps')} />
      )}

      <AdSlot placement="home" isPro={isPro} t={t} onPressUpgrade={() => openPaywall()} />
    </Screen>
  );
}

function CareRow({
  label,
  value,
  done,
  onPress,
  last = false,
}: {
  label: string;
  value: string;
  done: boolean;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.careRow, last && { borderBottomWidth: 0 }]}
      accessibilityRole="button"
    >
      <View style={[styles.careDot, done && { backgroundColor: C.green }]}>
        {done ? <Text style={styles.careDotText}>✓</Text> : null}
      </View>
      <Text style={styles.careLabel}>{label}</Text>
      <Text style={styles.careValue}>{value}</Text>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

function QuickChip({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.quickChip} onPress={onPress} accessibilityRole="button">
      <Text style={{ fontSize: 20 }}>{icon}</Text>
      <Text style={styles.quickLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  brand: { fontSize: 20, fontWeight: '800', color: C.green, letterSpacing: 0.5 },
  brandSub: { fontSize: 10.5, color: C.muted, letterSpacing: 0.6, marginTop: 1 },
  greeting: { fontSize: 26, fontWeight: '800', color: C.ink, marginTop: 16 },
  date: { fontSize: 13, color: C.muted, marginTop: 2 },
  heroTitle: { fontSize: 18, fontWeight: '700', color: C.ink, marginBottom: 4 },
  cardTitle: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  progress: { fontSize: 13, color: C.green, fontWeight: '700' },
  rowSpace: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  careRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.line,
  },
  careDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  careDotText: { color: C.white, fontSize: 11, fontWeight: '800' },
  careLabel: { flex: 1, fontSize: 14.5, color: C.ink },
  careValue: { fontSize: 13, color: C.muted, marginRight: 6 },
  chevron: { color: C.muted, fontSize: 16 },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickChip: {
    flex: 1,
    backgroundColor: '#F7F8F4',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.line,
  },
  quickLabel: { fontSize: 12, color: C.ink, marginTop: 4 },
  flash: { marginTop: 10, color: C.green, fontSize: 12.5, fontWeight: '600' },
  link: { color: C.green, fontSize: 12.5, fontWeight: '600' },
  smallDate: { fontSize: 11.5, color: C.muted },
  recentTitle: { fontSize: 14.5, color: C.ink, marginTop: 3 },
  thumb: { width: '100%', height: 150, borderRadius: 14 },
  thumbEmpty: { backgroundColor: '#F4F4EF', alignItems: 'center', justifyContent: 'center' },
});

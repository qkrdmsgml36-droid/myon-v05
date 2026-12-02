import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import AdSlot from '../AdSlot';
import {
  Body,
  Button,
  Card,
  Chip,
  ChipRow,
  Empty,
  Field,
  H1,
  H2,
  Muted,
  ProPill,
  Screen,
} from '../components/ui';
import { useApp } from '../AppProviders';
import type { I18nKey } from '../i18n';
import { exportReport } from '../report';
import type { RecordKind } from '../store';
import {
  addDays,
  isValidDate,
  sortByDateDesc,
  today,
  uid,
  withinDays,
} from '../store';
import { C, formatDate } from '../theme';

const KINDS: { kind: RecordKind; key: I18nKey }[] = [
  { kind: 'period', key: 'log.kind.period' },
  { kind: 'menopause', key: 'log.kind.menopause' },
  { kind: 'hospital', key: 'log.kind.hospital' },
  { kind: 'meal', key: 'log.kind.meal' },
  { kind: 'exercise', key: 'log.kind.exercise' },
  { kind: 'weight', key: 'log.kind.weight' },
  { kind: 'habit', key: 'log.kind.habit' },
  { kind: 'mood', key: 'log.kind.mood' },
];

const EXTRA_LABELS: Record<string, I18nKey> = {
  breath: 'log.kind.breath',
  'med-taken': 'log.kind.med',
};

export default function LogScreen({
  addOpen,
  onAddOpenChange,
}: {
  addOpen: boolean;
  onAddOpenChange: (open: boolean) => void;
}) {
  const { data, t, lang, isPro, mutate, openPaywall, noteSaved } = useApp();
  const [range, setRange] = useState<7 | 30 | 0>(7);
  const [kind, setKind] = useState<RecordKind>('menopause');
  const [date, setDate] = useState(today());
  const [title, setTitle] = useState('');
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const base = range === 0 ? data.records : data.records.filter((r) => withinDays(r.date, range));
    return sortByDateDesc(base);
  }, [data.records, range]);

  const grouped = useMemo(() => {
    const map: { date: string; items: typeof filtered }[] = [];
    for (const item of filtered) {
      const last = map[map.length - 1];
      if (last && last.date === item.date) last.items.push(item);
      else map.push({ date: item.date, items: [item] });
    }
    return map;
  }, [filtered]);

  const week = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(today(), -(6 - i)));
    const counts = days.map((d) => data.records.filter((r) => r.date === d).length);
    const max = Math.max(1, ...counts);
    const hot = data.records.filter((r) => r.kind === 'menopause' && withinDays(r.date, 7)).length;
    return { days, counts, max, hot };
  }, [data.records]);

  function kindLabel(k: string): string {
    const found = KINDS.find((x) => x.kind === k);
    if (found) return t(found.key);
    const extra = EXTRA_LABELS[k];
    return extra ? t(extra) : k;
  }

  async function save() {
    if (!isValidDate(date)) {
      Alert.alert(t('log.addTitle'), t('log.dateError'));
      return;
    }
    if (!title.trim()) {
      Alert.alert(t('log.addTitle'), t('log.titleError'));
      return;
    }
    await mutate((current) => ({
      ...current,
      records: [
        {
          id: uid(),
          kind,
          date,
          title: title.trim(),
          note: note.trim(),
          value: value.trim() || undefined,
          createdAt: new Date().toISOString(),
        },
        ...current.records,
      ],
    }));
    setTitle('');
    setValue('');
    setNote('');
    setDate(today());
    onAddOpenChange(false);
    noteSaved();
  }

  async function makeReport() {
    if (!isPro) {
      openPaywall(t('log.proBody'));
      return;
    }
    setBusy(true);
    const ok = await exportReport(data, lang, 30);
    setBusy(false);
    if (!ok) Alert.alert(t('log.title'), t('log.reportFailed'));
  }

  function remove(id: string) {
    Alert.alert(t('log.title'), t('log.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          mutate((current) => ({ ...current, records: current.records.filter((r) => r.id !== id) })),
      },
    ]);
  }

  return (
    <>
      <Screen bottomInset={24}>
        <View style={styles.headRow}>
          <View>
            <H1>{t('log.title')}</H1>
            <Muted>{t('log.count', { count: data.records.length })}</Muted>
          </View>
          <Pressable onPress={() => onAddOpenChange(true)} style={styles.addButton} accessibilityRole="button">
            <Text style={styles.addPlus}>＋</Text>
          </Pressable>
        </View>

        <ChipRow>
          <Chip label={t('log.filter7')} active={range === 7} onPress={() => setRange(7)} />
          <Chip label={t('log.filter30')} active={range === 30} onPress={() => setRange(30)} />
          <Chip label={t('log.filterAll')} active={range === 0} onPress={() => setRange(0)} />
        </ChipRow>

        <Card>
          <View style={styles.rowSpace}>
            <Text style={styles.cardTitle}>{t('log.trendTitle')}</Text>
            <Text style={styles.small}>
              {t('log.trendRecords')} {filtered.length} · {t('log.trendHotflash')} {week.hot}
            </Text>
          </View>
          <View style={styles.chart}>
            {week.counts.map((count, i) => (
              <View key={week.days[i]} style={styles.barCol}>
                <View
                  style={[
                    styles.bar,
                    { height: Math.max(4, (count / week.max) * 52) },
                    i === 6 && { backgroundColor: C.greenDark },
                  ]}
                />
                <Text style={styles.barLabel}>{week.days[i].slice(8)}</Text>
              </View>
            ))}
          </View>
          {filtered.length === 0 ? <Muted>{t('log.trendEmpty')}</Muted> : null}
        </Card>

        {isPro ? (
          <Card tone="soft">
            <Text style={styles.cardTitle}>{t('log.proTitle')}</Text>
            <Muted style={{ marginTop: 4 }}>{t('log.proBody')}</Muted>
            <Button label={t('log.reportCta')} onPress={makeReport} loading={busy} />
          </Card>
        ) : (
          <Pressable onPress={() => openPaywall(t('log.proBody'))}>
            <Card tone="lav">
              <View style={styles.rowSpace}>
                <Text style={styles.cardTitle}>{t('log.proTitle')}</Text>
                <ProPill label={t('common.pro')} />
              </View>
              <Muted style={{ marginTop: 4 }}>{t('log.proBody')}</Muted>
              <View style={styles.previewSheet}>
                <View style={styles.previewLine} />
                <View style={[styles.previewLine, { width: '72%' }]} />
                <View style={[styles.previewLine, { width: '88%' }]} />
                <View style={[styles.previewLine, { width: '54%' }]} />
              </View>
              <Button label={t('log.previewCta')} variant="gold" onPress={() => openPaywall(t('log.proBody'))} />
            </Card>
          </Pressable>
        )}

        <H2>{t('log.title')}</H2>
        {grouped.length === 0 ? (
          <Empty text={t('log.empty')} />
        ) : (
          grouped.map((group) => (
            <View key={group.date}>
              <Text style={styles.groupDate}>{formatDate(group.date, lang)}</Text>
              {group.items.map((item) => (
                <Card key={item.id} style={{ paddingVertical: 12 }}>
                  <View style={styles.rowSpace}>
                    <Text style={styles.kindTag}>{kindLabel(item.kind)}</Text>
                    <Pressable onPress={() => remove(item.id)} hitSlop={8}>
                      <Text style={styles.deleteText}>{t('common.delete')}</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.itemTitle}>{item.title}</Text>
                  {item.value ? <Muted>{item.value}</Muted> : null}
                  {item.note ? <Muted>{item.note}</Muted> : null}
                </Card>
              ))}
            </View>
          ))
        )}

        <AdSlot placement="log" isPro={isPro} t={t} onPressUpgrade={() => openPaywall()} />
      </Screen>

      <Modal visible={addOpen} animationType="slide" transparent onRequestClose={() => onAddOpenChange(false)}>
        <View style={styles.sheetBackdrop}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.sheetWrap}
          >
            <View style={styles.sheet}>
              <View style={styles.sheetHead}>
                <Text style={styles.cardTitle}>{t('log.addTitle')}</Text>
                <Pressable onPress={() => onAddOpenChange(false)} hitSlop={10}>
                  <Text style={{ fontSize: 17, color: C.muted }}>✕</Text>
                </Pressable>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <Text style={styles.label}>{t('log.kind')}</Text>
                <View style={styles.kindGrid}>
                  {KINDS.map((k) => (
                    <Chip
                      key={k.kind}
                      label={t(k.key)}
                      active={k.kind === kind}
                      onPress={() => setKind(k.kind)}
                    />
                  ))}
                </View>
                <Field label={`${t('log.date')} (YYYY-MM-DD)`} value={date} onChangeText={setDate} />
                <Field
                  label={t('log.titleField')}
                  value={title}
                  onChangeText={setTitle}
                  placeholder={t('log.titlePlaceholder')}
                />
                <Field
                  label={`${t('log.valueField')} (${t('common.optional')})`}
                  value={value}
                  onChangeText={setValue}
                  placeholder={t('log.valuePlaceholder')}
                />
                <Field label={t('log.noteField')} value={note} onChangeText={setNote} multiline />
                <Button label={t('log.save')} onPress={save} />
                <View style={{ height: 20 }} />
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPlus: { color: C.white, fontSize: 20, marginTop: -2 },
  rowSpace: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  small: { fontSize: 11.5, color: C.muted },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 78,
    gap: 8,
    marginTop: 12,
    marginBottom: 6,
  },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '62%', backgroundColor: C.green, borderRadius: 4, minHeight: 4 },
  barLabel: { fontSize: 9.5, color: C.muted, marginTop: 4 },
  previewSheet: {
    backgroundColor: C.white,
    borderRadius: 12,
    padding: 14,
    marginTop: 10,
    gap: 8,
  },
  previewLine: { height: 7, borderRadius: 4, backgroundColor: '#EDEFE9', width: '100%' },
  groupDate: {
    fontSize: 11.5,
    color: C.muted,
    marginTop: 10,
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  kindTag: {
    fontSize: 10.5,
    color: C.greenDark,
    backgroundColor: C.greenSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: 'hidden',
  },
  itemTitle: { fontSize: 14.5, color: C.ink, marginTop: 6 },
  deleteText: { fontSize: 11.5, color: C.danger },
  sheetBackdrop: { flex: 1, backgroundColor: C.overlay, justifyContent: 'flex-end' },
  sheetWrap: { maxHeight: '92%' },
  sheet: {
    backgroundColor: C.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 26,
  },
  sheetHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  label: { fontSize: 13, fontWeight: '600', color: C.ink, marginBottom: 8 },
  kindGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 14 },
});

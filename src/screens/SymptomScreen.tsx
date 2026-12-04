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
import { computeInsights, describeInsights } from '../insights';
import type { InsightLine } from '../insights';
import type { SymptomCategory } from '../menopause';
import {
  SYMPTOMS,
  SYMPTOM_CATEGORIES,
  TRIGGERS,
  intensityLabel,
  isValidTime,
  nowTime,
  slotLabel,
  slotOf,
  slotRangeLabel,
  symptomLabel,
  triggerLabel,
} from '../menopause';
import { exportDoctorReport, exportSampleDoctorReport } from '../report';
import type { SymptomLog } from '../store';
import { isValidDate, sortByDateDesc, today, uid } from '../store';
import { C, formatDate } from '../theme';

const ICONS: Record<InsightLine['kind'], string> = {
  logging: '🗓',
  timing: '🕰',
  intensity: '📈',
  sleep: '🌙',
  trigger: '☕️',
  top: '📌',
};

export default function SymptomScreen({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { data, t, lang, isPro, mutate, openPaywall, noteSaved } = useApp();
  const [range, setRange] = useState<7 | 30>(30);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<SymptomCategory>('vasomotor');
  const [symptomId, setSymptomId] = useState<string>('hot_flash');
  const [intensity, setIntensity] = useState(0);
  const [triggers, setTriggers] = useState<string[]>([]);
  const [time, setTime] = useState(nowTime());
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'sample' | 'export' | null>(null);
  const [reportDays, setReportDays] = useState<30 | 90>(30);

  const insights = useMemo(() => computeInsights(data.symptomLogs, range), [data.symptomLogs, range]);
  const lines = useMemo(
    () => (insights.loggedDays >= 1 ? describeInsights(insights, lang) : []),
    [insights, lang],
  );
  const todays = useMemo(
    () => sortByDateDesc(data.symptomLogs.filter((l) => l.date === today())),
    [data.symptomLogs],
  );
  const monthly = useMemo(
    () => computeInsights(data.symptomLogs, 30),
    [data.symptomLogs],
  );
  const stage = data.settings.menoStage;

  function resetForm() {
    setEditingId(null);
    setCategory('vasomotor');
    setSymptomId('hot_flash');
    setIntensity(0);
    setTriggers([]);
    setTime(nowTime());
    setDate(today());
    setNote('');
  }

  function openNew() {
    resetForm();
    setSheetOpen(true);
  }

  function openEdit(log: SymptomLog) {
    setEditingId(log.id);
    setSymptomId(log.symptomId);
    const def = SYMPTOMS.find((s) => s.id === log.symptomId);
    if (def) setCategory(def.cat);
    setIntensity(log.intensity);
    setTriggers(log.triggers);
    setTime(log.time);
    setDate(log.date);
    setNote(log.note);
    setSheetOpen(true);
  }

  async function save() {
    if (!isValidDate(date)) {
      Alert.alert(t('symptom.addTitle'), t('log.dateError'));
      return;
    }
    if (!isValidTime(time)) {
      Alert.alert(t('symptom.addTitle'), t('symptom.invalidTime'));
      return;
    }
    if (!symptomId) {
      Alert.alert(t('symptom.addTitle'), t('symptom.invalidSymptom'));
      return;
    }
    const entry: SymptomLog = {
      id: editingId ?? uid(),
      date,
      symptomId,
      intensity,
      time,
      triggers,
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };
    await mutate((current) => ({
      ...current,
      symptomLogs: editingId
        ? current.symptomLogs.map((l) => (l.id === editingId ? entry : l))
        : [entry, ...current.symptomLogs],
    }));
    setSheetOpen(false);
    resetForm();
    noteSaved();
  }

  function remove(id: string) {
    Alert.alert(t('symptom.title'), t('symptom.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          mutate((current) => ({
            ...current,
            symptomLogs: current.symptomLogs.filter((l) => l.id !== id),
          })),
      },
    ]);
  }

  async function previewSample() {
    setBusy('sample');
    const ok = await exportSampleDoctorReport(lang, reportDays);
    setBusy(null);
    if (!ok) Alert.alert(t('symptom.reportTitle'), t('symptom.exportFailed'));
  }

  async function exportMine() {
    if (!isPro) {
      openPaywall(t('symptom.proLocked'));
      return;
    }
    if (monthly.loggedDays < 3) {
      Alert.alert(t('symptom.reportTitle'), t('symptom.notEnough'));
      return;
    }
    setBusy('export');
    const ok = await exportDoctorReport(data, lang, reportDays);
    setBusy(null);
    if (!ok) Alert.alert(t('symptom.reportTitle'), t('symptom.exportFailed'));
  }

  function toggleTrigger(id: string) {
    setTriggers((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
  }

  const categorySymptoms = SYMPTOMS.filter((s) => s.cat === category);

  return (
    <>
      <Screen bottomInset={24}>
        <View style={styles.headRow}>
          <View style={{ flex: 1 }}>
            <H1>{t('symptom.title')}</H1>
            <Muted>{t('symptom.count', { count: insights.totalCount, hot: insights.hotFlash })}</Muted>
          </View>
          <Pressable onPress={openNew} style={styles.addButton} accessibilityRole="button" accessibilityLabel={t('symptom.addCta')}>
            <Text style={styles.addPlus}>＋</Text>
          </Pressable>
        </View>

        <ChipRow>
          <Chip label={t('symptom.range7')} active={range === 7} onPress={() => setRange(7)} />
          <Chip label={t('symptom.range30')} active={range === 30} onPress={() => setRange(30)} />
        </ChipRow>

        <Card tone="soft">
          <View style={styles.rowSpace}>
            <Text style={styles.cardTitle}>{t('symptom.insightTitle')}</Text>
            <Pressable onPress={onOpenSettings} hitSlop={8}>
              <Text style={styles.stageLink}>{stage ? t('settings.stageTitle') : '＋'}</Text>
            </Pressable>
          </View>
          {lines.length === 0 ? (
            <Muted style={{ marginTop: 6 }}>{t('symptom.insightEmpty')}</Muted>
          ) : (
            lines.slice(0, 4).map((line) => (
              <View key={line.kind} style={styles.insightRow}>
                <Text style={styles.insightIcon}>{ICONS[line.kind]}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.insightHead}>{line.headline}</Text>
                  <Text style={styles.insightDetail}>{line.detail}</Text>
                </View>
              </View>
            ))
          )}
          {insights.loggedDays > 0 ? (
            <View style={styles.slotBars}>
              {(['night', 'morning', 'afternoon', 'evening'] as const).map((id) => {
                const count = insights.logs.filter(
                  (l) => slotOf(l.time) === id && (l.symptomId === 'hot_flash' || l.symptomId === 'night_sweat'),
                ).length;
                const max = Math.max(
                  1,
                  ...(['night', 'morning', 'afternoon', 'evening'] as const).map(
                    (x) =>
                      insights.logs.filter(
                        (l) => slotOf(l.time) === x && (l.symptomId === 'hot_flash' || l.symptomId === 'night_sweat'),
                      ).length,
                  ),
                );
                return (
                  <View key={id} style={styles.slotCol}>
                    <View style={[styles.slotBar, { height: Math.max(4, (count / max) * 40) }]} />
                    <Text style={styles.slotCount}>{count}</Text>
                    <Text style={styles.slotName}>{slotLabel(lang, id)}</Text>
                    <Text style={styles.slotRange}>{slotRangeLabel(lang, id)}</Text>
                  </View>
                );
              })}
            </View>
          ) : null}
          <Muted style={styles.insightNote}>{t('symptom.insightNote')}</Muted>
        </Card>

        <Card>
          <Text style={styles.cardTitle}>{t('symptom.today')}</Text>
          {todays.length === 0 ? (
            <Muted style={{ marginTop: 6 }}>{t('symptom.noToday')}</Muted>
          ) : (
            todays.map((log) => (
              <Pressable key={log.id} onPress={() => openEdit(log)} style={styles.entryRow} accessibilityRole="button">
                <View style={{ flex: 1 }}>
                  <Text style={styles.entryTitle}>{symptomLabel(lang, log.symptomId)}</Text>
                  <Text style={styles.entryMeta}>
                    {log.time} · {intensityLabel(lang, log.intensity)}
                    {log.triggers.length ? ` · ${log.triggers.map((x) => triggerLabel(lang, x)).join(', ')}` : ''}
                  </Text>
                  {log.note ? <Text style={styles.entryNote}>{log.note}</Text> : null}
                </View>
                <Pressable onPress={() => remove(log.id)} hitSlop={10}>
                  <Text style={styles.deleteText}>{t('common.delete')}</Text>
                </Pressable>
              </Pressable>
            ))
          )}
          <Button label={t('symptom.addCta')} variant="secondary" onPress={openNew} />
        </Card>

        <Card tone="lav">
          <View style={styles.rowSpace}>
            <Text style={styles.cardTitle}>{t('symptom.reportTitle')}</Text>
            {!isPro ? <ProPill label={t('common.pro')} /> : null}
          </View>
          <Muted style={{ marginTop: 4 }}>{t('symptom.reportBody')}</Muted>

          <Text style={styles.label}>{t('symptom.range')}</Text>
          <ChipRow>
            <Chip label={t('symptom.range30')} active={reportDays === 30} onPress={() => setReportDays(30)} />
            <Chip label={t('symptom.range90')} active={reportDays === 90} onPress={() => setReportDays(90)} />
          </ChipRow>

          <View style={styles.previewSheet}>
            <Text style={styles.previewTitle}>{t('symptom.previewTitle')}</Text>
            {['1', '2', '3', '4'].map((n) => (
              <View key={n} style={styles.previewItem}>
                <View style={styles.previewDot} />
                <Text style={styles.previewText}>{t(`symptom.previewItem${n}` as 'symptom.previewItem1')}</Text>
              </View>
            ))}
            <Text style={styles.previewNote}>{t('symptom.sampleNote')}</Text>
          </View>

          <Button
            label={t('symptom.previewCta')}
            variant="gold"
            onPress={previewSample}
            loading={busy === 'sample'}
          />
          <Button
            label={isPro ? t('symptom.exportCta') : t('symptom.proCta')}
            onPress={exportMine}
            loading={busy === 'export'}
            variant={isPro ? 'primary' : 'secondary'}
          />
          {!isPro ? <Muted style={styles.lockedNote}>{t('symptom.proLocked')}</Muted> : null}
        </Card>

        <H2>{t('log.title')}</H2>
        {data.symptomLogs.length === 0 ? (
          <Empty text={t('symptom.empty')} />
        ) : (
          sortByDateDesc(data.symptomLogs)
            .slice(0, 12)
            .map((log) => (
              <Card key={log.id} style={{ paddingVertical: 11 }}>
                <View style={styles.rowSpace}>
                  <Text style={styles.entryTitle}>{symptomLabel(lang, log.symptomId)}</Text>
                  <Text style={styles.entryMeta}>{formatDate(log.date, lang)}</Text>
                </View>
                <Muted>
                  {log.time} · {intensityLabel(lang, log.intensity)}
                  {log.triggers.length ? ` · ${log.triggers.map((x) => triggerLabel(lang, x)).join(', ')}` : ''}
                </Muted>
                {log.note ? <Muted>{log.note}</Muted> : null}
              </Card>
            ))
        )}

        <AdSlot placement="log" isPro={isPro} t={t} onPressUpgrade={() => openPaywall()} />
      </Screen>

      <Modal visible={sheetOpen} animationType="slide" transparent onRequestClose={() => setSheetOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.sheetWrap}
          >
            <View style={styles.sheet}>
              <View style={styles.sheetHead}>
                <Text style={styles.cardTitle}>{t('symptom.addTitle')}</Text>
                <Pressable onPress={() => setSheetOpen(false)} hitSlop={10}>
                  <Text style={{ fontSize: 17, color: C.muted }}>✕</Text>
                </Pressable>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <Text style={styles.label}>{t('symptom.group')}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
                  {SYMPTOM_CATEGORIES.map((cat) => (
                    <Chip
                      key={cat.id}
                      label={`${cat.icon} ${cat.label[lang]}`}
                      active={cat.id === category}
                      onPress={() => setCategory(cat.id)}
                    />
                  ))}
                </ScrollView>

                <Text style={styles.label}>{t('symptom.pick')}</Text>
                <View style={styles.symptomGrid}>
                  {categorySymptoms.map((symptom) => (
                    <Chip
                      key={symptom.id}
                      label={symptom.label[lang]}
                      active={symptom.id === symptomId}
                      onPress={() => setSymptomId(symptom.id)}
                    />
                  ))}
                </View>

                <Text style={styles.label}>{t('symptom.intensity')}</Text>
                <Muted style={{ marginBottom: 7 }}>{t('symptom.intensityHint')}</Muted>
                <View style={styles.scaleRow}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Pressable
                      key={n}
                      onPress={() => setIntensity(intensity === n ? 0 : n)}
                      style={[styles.scaleChip, intensity === n && styles.scaleChipActive]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: intensity === n }}
                    >
                      <Text style={[styles.scaleText, intensity === n && { color: C.white }]}>{n}</Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.label}>{t('symptom.time')}</Text>
                <View style={styles.timeRow}>
                  <Field value={time} onChangeText={setTime} placeholder="03:10" style={{ flex: 1, marginBottom: 8 }} />
                  {(['night', 'morning', 'afternoon', 'evening'] as const).map((slot) => (
                    <Pressable
                      key={slot}
                      onPress={() =>
                        setTime(
                          slot === 'night' ? '03:00' : slot === 'morning' ? '08:00' : slot === 'afternoon' ? '14:00' : '20:00',
                        )
                      }
                      style={[styles.slotChip, slotOf(time) === slot && styles.slotChipActive]}
                    >
                      <Text style={[styles.slotChipText, slotOf(time) === slot && { color: C.white }]}>{slotLabel(lang, slot)}</Text>
                    </Pressable>
                  ))}
                </View>

                <Field
                  label={`${t('log.date')} (YYYY-MM-DD)`}
                  value={date}
                  onChangeText={setDate}
                  placeholder={today()}
                />

                <Text style={styles.label}>{t('symptom.triggers')}</Text>
                <View style={styles.triggerWrap}>
                  {TRIGGERS.map((trigger) => (
                    <Chip
                      key={trigger.id}
                      label={trigger.label[lang]}
                      active={triggers.includes(trigger.id)}
                      onPress={() => toggleTrigger(trigger.id)}
                    />
                  ))}
                </View>

                <Field
                  label={t('symptom.note')}
                  value={note}
                  onChangeText={setNote}
                  placeholder={t('symptom.notePlaceholder')}
                  multiline
                />
                <Button label={t('symptom.save')} onPress={save} />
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
  stageLink: { fontSize: 12, color: C.green, fontWeight: '600' },
  insightRow: { flexDirection: 'row', marginTop: 10, alignItems: 'flex-start' },
  insightIcon: { fontSize: 15, width: 24 },
  insightHead: { fontSize: 13.5, fontWeight: '700', color: C.ink },
  insightDetail: { fontSize: 11.5, color: C.muted, lineHeight: 16, marginTop: 2 },
  insightNote: { fontSize: 10.5, marginTop: 12, lineHeight: 15 },
  slotBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 14 },
  slotCol: { flex: 1, alignItems: 'center' },
  slotBar: { width: 20, backgroundColor: C.green, borderRadius: 3, minHeight: 4 },
  slotCount: { fontSize: 10.5, fontWeight: '700', color: C.greenDark, marginTop: 3 },
  slotName: { fontSize: 9.5, color: C.muted },
  slotRange: { fontSize: 8.5, color: C.muted },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.line,
  },
  entryTitle: { fontSize: 14, fontWeight: '600', color: C.ink },
  entryMeta: { fontSize: 11, color: C.muted, marginTop: 2 },
  entryNote: { fontSize: 11.5, color: C.ink, marginTop: 3 },
  deleteText: { fontSize: 11.5, color: C.danger, marginLeft: 8 },
  label: { fontSize: 13, fontWeight: '600', color: C.ink, marginBottom: 8, marginTop: 10 },
  previewSheet: {
    backgroundColor: C.white,
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
    marginBottom: 2,
    gap: 6,
  },
  previewTitle: { fontSize: 11.5, fontWeight: '700', color: C.greenDark, marginBottom: 2 },
  previewItem: { flexDirection: 'row', alignItems: 'flex-start' },
  previewDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: C.green, marginTop: 6, marginRight: 7 },
  previewText: { flex: 1, fontSize: 11, color: C.ink, lineHeight: 16 },
  previewNote: { fontSize: 10, color: C.muted, marginTop: 3 },
  lockedNote: { fontSize: 10.5, marginTop: 8 },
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
    marginBottom: 6,
  },
  catRow: { gap: 7, paddingBottom: 4 },
  symptomGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 6 },
  scaleRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  scaleChip: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scaleChipActive: { backgroundColor: C.green, borderColor: C.green },
  scaleText: { fontSize: 15, fontWeight: '700', color: C.ink },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  slotChip: {
    paddingHorizontal: 9,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: C.greenSoft,
    marginBottom: 8,
  },
  slotChipActive: { backgroundColor: C.green },
  slotChipText: { fontSize: 10.5, color: C.ink },
  triggerWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 },
});

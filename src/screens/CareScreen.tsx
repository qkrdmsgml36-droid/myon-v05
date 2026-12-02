import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Body,
  Bonus,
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
  Segmented,
} from '../components/ui';
import { useApp } from '../AppProviders';
import { emergencyNumbers } from '../i18n';
import {
  cancelBreathing,
  cancelMedication,
  scheduleBreathing,
  scheduleMedication,
} from '../notifications';
import { addDays, today, uid } from '../store';
import { C, formatDate } from '../theme';

export type CareSegment = 'breath' | 'meds' | 'safety';

export default function CareScreen({
  segment,
  onSegmentChange,
}: {
  segment: CareSegment;
  onSegmentChange: (s: CareSegment) => void;
}) {
  const { t } = useApp();

  return (
    <Screen bottomInset={24}>
      <H1>{t('care.title')}</H1>
      <Segmented
        value={segment}
        onChange={onSegmentChange}
        options={[
          { value: 'breath', label: t('care.breathTab') },
          { value: 'meds', label: t('care.medsTab') },
          { value: 'safety', label: t('care.safetyTab') },
        ]}
      />
      {segment === 'breath' ? <BreathSection /> : segment === 'meds' ? <MedsSection /> : <SafetySection />}
    </Screen>
  );
}

/* ------------------------------------------------------------------ *
 * Breath
 * ------------------------------------------------------------------ */

type Phase = { kind: 'in' | 'hold' | 'out' | 'rest'; seconds: number };
type Pattern = { id: string; label: string; phases: Phase[]; pro: boolean };

const PATTERNS: Pattern[] = [
  {
    id: '478',
    label: '4 · 7 · 8',
    phases: [
      { kind: 'in', seconds: 4 },
      { kind: 'hold', seconds: 7 },
      { kind: 'out', seconds: 8 },
    ],
    pro: false,
  },
  {
    id: 'box',
    label: 'Box 4 · 4 · 4 · 4',
    phases: [
      { kind: 'in', seconds: 4 },
      { kind: 'hold', seconds: 4 },
      { kind: 'out', seconds: 4 },
      { kind: 'rest', seconds: 4 },
    ],
    pro: false,
  },
  {
    id: 'even',
    label: '6 · 0 · 6',
    phases: [
      { kind: 'in', seconds: 6 },
      { kind: 'out', seconds: 6 },
    ],
    pro: true,
  },
];

const DURATIONS = [1, 3, 5];

function BreathSection() {
  const { data, t, isPro, mutate, openPaywall, noteSaved, lang } = useApp();
  const [patternId, setPatternId] = useState('478');
  const [minutes, setMinutes] = useState(3);
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [finished, setFinished] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [times, setTimes] = useState<string[]>(data.safety.breathTimes);
  const [busy, setBusy] = useState(false);

  const pattern = PATTERNS.find((p) => p.id === patternId) ?? PATTERNS[0];
  const cycle = pattern.phases.reduce((sum, p) => sum + p.seconds, 0);
  const total = minutes * 60;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (running && seconds >= total) {
      setRunning(false);
      setFinished(true);
    }
  }, [seconds, total, running]);

  const phase = useMemo(() => {
    let pos = seconds % cycle;
    for (let i = 0; i < pattern.phases.length; i += 1) {
      const p = pattern.phases[i];
      if (pos < p.seconds) return { ...p, left: p.seconds - pos };
      pos -= p.seconds;
    }
    return { ...pattern.phases[0], left: pattern.phases[0].seconds };
  }, [seconds, cycle, pattern]);

  const breathCount = data.records.filter((r) => r.kind === 'breath' && r.date === today()).length;

  function choosePattern(p: Pattern) {
    if (p.pro && !isPro) {
      openPaywall(t('breath.proSoundsBody'));
      return;
    }
    setPatternId(p.id);
    setSeconds(0);
    setFinished(false);
    setRunning(false);
  }

  function start() {
    if (finished) {
      setSeconds(0);
      setFinished(false);
    }
    setRunning(true);
  }

  async function saveSession() {
    await mutate((current) => ({
      ...current,
      records: [
        {
          id: uid(),
          kind: 'breath',
          date: today(),
          title: `${t('breath.title')} · ${pattern.label}`,
          note: `${minutes}${lang === 'ko' ? '분' : ' min'}`,
          createdAt: new Date().toISOString(),
        },
        ...current.records,
      ],
    }));
    setSavedFlash(true);
    noteSaved();
    setTimeout(() => setSavedFlash(false), 1800);
    setFinished(false);
    setSeconds(0);
  }

  async function toggleReminders() {
    setBusy(true);
    try {
      if (data.safety.breathNotificationIds.length) {
        await cancelBreathing(data.safety.breathNotificationIds);
        await mutate((current) => ({
          ...current,
          safety: { ...current.safety, breathNotificationIds: [], breathTimes: times },
        }));
      } else {
        const ids = await scheduleBreathing(times, lang);
        await mutate((current) => ({
          ...current,
          safety: { ...current.safety, breathNotificationIds: ids, breathTimes: times },
        }));
        Alert.alert(t('breath.reminders'), t('breath.enabled'));
      }
    } catch (error) {
      Alert.alert(t('common.error'), String((error as Error).message || error));
    } finally {
      setBusy(false);
    }
  }

  const phaseLabel =
    phase.kind === 'in'
      ? t('breath.phaseIn')
      : phase.kind === 'hold'
        ? t('breath.phaseHold')
        : phase.kind === 'out'
          ? t('breath.phaseOut')
          : t('breath.phaseRest');

  return (
    <>
      <Card tone="soft">
        <View style={styles.rowSpace}>
          <Text style={styles.cardTitle}>{t('breath.title')}</Text>
          <Text style={styles.progress}>{t('breath.todayCount', { done: Math.min(breathCount, 3), total: 3 })}</Text>
        </View>
        <Muted>{t('breath.subtitle')}</Muted>
      </Card>

      <Card>
        <View style={[styles.breathCircle, running && styles.breathCircleActive]}>
          <Text style={styles.phaseLabel}>{running || finished ? phaseLabel : `${minutes}`}</Text>
          <Text style={styles.phaseCount}>
            {running || finished ? phase.left : t('common.min')}
          </Text>
          <Text style={styles.phaseSub}>
            {running || finished ? pattern.label : `${seconds}s / ${total}s`}
          </Text>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.min(100, (seconds / total) * 100)}%` }]} />
        </View>

        {finished ? (
          <Button label={savedFlash ? t('breath.saved') : t('breath.save')} onPress={saveSession} />
        ) : (
          <Button
            label={running ? t('breath.pause') : seconds > 0 ? t('breath.resume') : t('breath.start')}
            onPress={() => (running ? setRunning(false) : start())}
          />
        )}
        {seconds > 0 && !finished ? (
          <Button
            label={t('breath.reset')}
            variant="ghost"
            onPress={() => {
              setRunning(false);
              setSeconds(0);
            }}
          />
        ) : null}

        <Text style={styles.label}>{t('breath.pattern')}</Text>
        <ChipRow>
          {PATTERNS.map((p) => (
            <Chip
              key={p.id}
              label={p.label}
              active={p.id === patternId}
              locked={p.pro && !isPro}
              onPress={() => choosePattern(p)}
            />
          ))}
        </ChipRow>

        <Text style={styles.label}>{t('breath.duration')}</Text>
        <ChipRow>
          {DURATIONS.map((m) => (
            <Chip
              key={m}
              label={`${m} ${t('common.min')}`}
              active={m === minutes}
              onPress={() => {
                setMinutes(m);
                setSeconds(0);
                setFinished(false);
                setRunning(false);
              }}
            />
          ))}
        </ChipRow>

        <Muted style={{ marginTop: 4 }}>{t('breath.safety')}</Muted>
      </Card>

      <Card tone="lav">
        <View style={styles.rowSpace}>
          <Text style={styles.cardTitle}>{t('breath.proSounds')}</Text>
          {isPro ? <ProPill label={t('common.pro')} /> : <ProPill label={t('common.locked')} />}
        </View>
        <Muted style={{ marginTop: 4 }}>{t('breath.proSoundsBody')}</Muted>
        <View style={{ marginTop: 10, gap: 8 }}>
          {(['breath.sound.rain', 'breath.sound.ocean', 'breath.sound.forest'] as const).map((key) => (
            <Pressable
              key={key}
              onPress={() => (!isPro ? openPaywall(t('breath.proSoundsBody')) : undefined)}
              style={styles.soundRow}
            >
              <Text style={{ fontSize: 16 }}>{isPro ? '🎧' : '🔒'}</Text>
              <Text style={styles.soundLabel}>{t(key)}</Text>
              {!isPro ? <Text style={styles.lockText}>{t('breath.unlock')}</Text> : null}
            </Pressable>
          ))}
        </View>
      </Card>

      <Card>
        <Text style={styles.cardTitle}>{t('breath.reminders')}</Text>
        {times.map((value, i) => (
          <Field
            key={i}
            label={`${t((['breath.morning', 'breath.noon', 'breath.evening'] as const)[i])} (HH:MM)`}
            value={value}
            onChangeText={(v) =>
              setTimes((current) => current.map((old, j) => (j === i ? v : old)))
            }
          />
        ))}
        <Button
          label={data.safety.breathNotificationIds.length ? t('breath.disable') : t('breath.enable')}
          variant="secondary"
          loading={busy}
          onPress={toggleReminders}
        />
        <Muted style={{ marginTop: 8 }}>{t('breath.noForce')}</Muted>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ *
 * Medications
 * ------------------------------------------------------------------ */

function MedsSection() {
  const { data, t, isPro, mutate, openPaywall, lang } = useApp();
  const [name, setName] = useState('');
  const [time, setTime] = useState('08:00');
  const [hideName, setHideName] = useState(false);
  const [busy, setBusy] = useState(false);

  function takenToday(medId: string): boolean {
    return data.records.some((r) => r.kind === 'med-taken' && r.date === today() && r.value === medId);
  }

  async function toggleTaken(medId: string) {
    await mutate((current) => {
      const exists = current.records.some(
        (r) => r.kind === 'med-taken' && r.date === today() && r.value === medId,
      );
      if (exists) {
        return {
          ...current,
          records: current.records.filter(
            (r) => !(r.kind === 'med-taken' && r.date === today() && r.value === medId),
          ),
        };
      }
      const med = current.medicines.find((m) => m.id === medId);
      return {
        ...current,
        records: [
          {
            id: uid(),
            kind: 'med-taken',
            date: today(),
            title: med?.name ?? '',
            note: '✓',
            value: medId,
            createdAt: new Date().toISOString(),
          },
          ...current.records,
        ],
      };
    });
    // Emit the interstitial only outside the Care tab policy — handled by Log/Home.
  }

  async function addMedicine() {
    if (!name.trim()) {
      Alert.alert(t('meds.title'), t('meds.invalid'));
      return;
    }
    if (!isPro && data.medicines.length >= 2) {
      openPaywall(t('meds.limitBody'));
      return;
    }
    if (hideName && !isPro) {
      openPaywall(t('meds.hideNamePro'));
      return;
    }
    setBusy(true);
    try {
      const notificationId = await scheduleMedication({
        name: name.trim(),
        time,
        hideName: hideName && isPro,
        lang,
      });
      await mutate((current) => ({
        ...current,
        medicines: [
          ...current.medicines,
          {
            id: uid(),
            name: name.trim(),
            time,
            privateNotification: hideName && isPro,
            notificationId,
          },
        ],
      }));
      setName('');
    } catch (error) {
      Alert.alert(t('common.error'), String((error as Error).message || error));
    } finally {
      setBusy(false);
    }
  }

  function removeMedicine(id: string) {
    Alert.alert(t('meds.title'), t('meds.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          const med = data.medicines.find((m) => m.id === id);
          await cancelMedication(med?.notificationId);
          await mutate((current) => ({
            ...current,
            medicines: current.medicines.filter((m) => m.id !== id),
          }));
        },
      },
    ]);
  }

  return (
    <>
      <Card tone="soft">
        <Text style={styles.cardTitle}>{t('meds.title')}</Text>
        <Muted>{t('meds.subtitle')}</Muted>
      </Card>

      {data.medicines.length === 0 ? (
        <Empty text={t('meds.empty')} />
      ) : (
        data.medicines.map((med) => {
          const taken = takenToday(med.id);
          const days = Array.from({ length: 7 }, (_, i) => addDays(today(), -i));
          const adherence = days.filter((d) =>
            data.records.some((r) => r.kind === 'med-taken' && r.date === d && r.value === med.id),
          ).length;
          return (
            <Card key={med.id}>
              <View style={styles.rowSpace}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{med.name}</Text>
                  <Text style={styles.small}>
                    {med.time}
                    {med.privateNotification ? ' · 🔒' : ''}
                  </Text>
                </View>
                <Pressable
                  onPress={() => toggleTaken(med.id)}
                  style={[styles.check, taken && styles.checkDone]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: taken }}
                >
                  <Text style={{ color: taken ? C.white : C.green, fontWeight: '800' }}>✓</Text>
                </Pressable>
              </View>
              <Text style={styles.small}>
                {taken ? t('meds.taken') : t('meds.notTaken')} · {t('meds.adherence', { done: adherence, total: 7 })}
              </Text>
              <View style={styles.adherenceRow}>
                {days
                  .slice()
                  .reverse()
                  .map((d) => {
                    const done = data.records.some(
                      (r) => r.kind === 'med-taken' && r.date === d && r.value === med.id,
                    );
                    return <View key={d} style={[styles.adherenceDot, done && { backgroundColor: C.green }]} />;
                  })}
              </View>
              <Pressable onPress={() => removeMedicine(med.id)} style={{ marginTop: 10 }}>
                <Text style={styles.deleteText}>{t('common.delete')}</Text>
              </Pressable>
            </Card>
          );
        })
      )}

      {!isPro ? (
        <Card tone="lav">
          <Text style={styles.cardTitle}>{t('meds.limitTitle')}</Text>
          <Muted style={{ marginTop: 4 }}>{t('meds.limitBody')}</Muted>
          <Button label={t('meds.limitCta')} variant="gold" onPress={() => openPaywall(t('meds.limitBody'))} />
        </Card>
      ) : null}

      <Card>
        <Text style={styles.cardTitle}>{t('meds.add')}</Text>
        <Field label={t('meds.name')} value={name} onChangeText={setName} placeholder="Estradiol / 오메가3" />
        <Field label={t('meds.time')} value={time} onChangeText={setTime} keyboardType="numeric" />
        <Pressable
          onPress={() => (isPro ? setHideName((v) => !v) : openPaywall(t('meds.hideNamePro')))}
          style={styles.toggleRow}
        >
          <Text style={styles.checkbox}>{hideName && isPro ? '☑' : '☐'}</Text>
          <Text style={{ flex: 1, color: C.ink, fontSize: 13.5 }}>{t('meds.hideName')}</Text>
          {!isPro ? <ProPill label={t('common.pro')} /> : null}
        </Pressable>
        <Button label={t('meds.add')} onPress={addMedicine} loading={busy} />
        <Muted style={{ marginTop: 8 }}>{t('meds.note')}</Muted>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ *
 * Safety
 * ------------------------------------------------------------------ */

function SafetySection() {
  const { data, t, isPro, lang, mutate, openPaywall } = useApp();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const numbers = emergencyNumbers(lang);
  const checked = data.safety.checkIns.includes(today());

  function call(number: string) {
    Linking.openURL(`tel:${number}`).catch(() => Alert.alert(t('common.error')));
  }

  async function checkIn() {
    if (checked) return;
    await mutate((current) => ({
      ...current,
      safety: { ...current.safety, checkIns: [today(), ...current.safety.checkIns].slice(0, 365) },
    }));
  }

  async function addContact() {
    if (!isPro && data.safety.contacts.length >= 1) {
      openPaywall(t('safety.contactLimit'));
      return;
    }
    const cleaned = phone.replace(/[\s-]/g, '');
    if (!name.trim() || !/^[0-9+]{8,15}$/.test(cleaned)) {
      Alert.alert(t('safety.contactTitle'), t('safety.invalidContact'));
      return;
    }
    await mutate((current) => ({
      ...current,
      safety: {
        ...current.safety,
        contacts: [...current.safety.contacts, { id: uid(), name: name.trim(), phone: cleaned }],
      },
    }));
    setName('');
    setPhone('');
  }

  return (
    <>
      <Card tone="soft">
        <Text style={styles.cardTitle}>{t('safety.title')}</Text>
        <Muted>{t('safety.subtitle')}</Muted>
      </Card>

      <Card>
        <Text style={styles.cardTitle}>{t('safety.checkinTitle')}</Text>
        <Muted>{checked ? t('safety.checkinDone') : t('safety.checkinAsk')}</Muted>
        <Button
          label={checked ? t('safety.checkinDone') : t('safety.checkinOk')}
          variant={checked ? 'secondary' : 'primary'}
          onPress={checkIn}
        />
        <Text style={styles.small}>
          {data.safety.checkIns[0]
            ? t('safety.lastCheckin', { date: formatDate(data.safety.checkIns[0], lang) })
            : t('safety.checkinAsk')}
        </Text>
      </Card>

      <Card>
        <Text style={styles.cardTitle}>{t('safety.emergencyTitle')}</Text>
        <Muted>{t('safety.emergencyBody')}</Muted>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {numbers.map((n) => (
            <Button
              key={n.number}
              label={t('safety.call', { number: n.label })}
              variant="danger"
              style={{ flex: 1 }}
              onPress={() => call(n.number)}
            />
          ))}
        </View>
      </Card>

      <Card>
        <View style={styles.rowSpace}>
          <Text style={styles.cardTitle}>{t('safety.contactTitle')}</Text>
          {!isPro ? <ProPill label={`${data.safety.contacts.length}/1`} /> : null}
        </View>
        {data.safety.contacts.length === 0 ? <Muted>{t('safety.contactTitle')}</Muted> : null}
        {data.safety.contacts.map((c) => (
          <View key={c.id} style={styles.contactRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.ink, fontSize: 14.5 }}>{c.name}</Text>
              <Text style={styles.small}>{c.phone}</Text>
            </View>
            <Pressable onPress={() => call(c.phone)} style={styles.callButton}>
              <Text style={{ color: C.green, fontWeight: '700', fontSize: 12.5 }}>{t('safety.callContact')}</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                mutate((current) => ({
                  ...current,
                  safety: {
                    ...current.safety,
                    contacts: current.safety.contacts.filter((x) => x.id !== c.id),
                  },
                }))
              }
            >
              <Text style={styles.deleteText}>{t('common.delete')}</Text>
            </Pressable>
          </View>
        ))}
        <Field label={t('safety.contactName')} value={name} onChangeText={setName} />
        <Field label={t('safety.phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Button label={t('safety.addContact')} variant="secondary" onPress={addContact} />
        {!isPro ? <Muted style={{ marginTop: 8 }}>{t('safety.contactLimit')}</Muted> : null}
      </Card>

      <Card tone="lav">
        <View style={styles.rowSpace}>
          <Text style={styles.cardTitle}>{t('safety.familyTitle')}</Text>
          <ProPill label={t('safety.familyComing')} />
        </View>
        <Muted style={{ marginTop: 6 }}>{t('safety.familyBody')}</Muted>
      </Card>

      <Bonus text={t('safety.privacy')} />
    </>
  );
}

const styles = StyleSheet.create({
  rowSpace: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  progress: { fontSize: 13, color: C.green, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', color: C.ink, marginTop: 14, marginBottom: 8 },
  small: { fontSize: 12, color: C.muted, marginTop: 4 },
  breathCircle: {
    width: 170,
    height: 170,
    borderRadius: 85,
    alignSelf: 'center',
    borderWidth: 1.5,
    borderColor: C.line,
    backgroundColor: '#F8FAF6',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 12,
  },
  breathCircleActive: { borderColor: C.green, backgroundColor: C.greenSoft },
  phaseLabel: { fontSize: 15, color: C.greenDark, fontWeight: '700' },
  phaseCount: { fontSize: 40, fontWeight: '300', color: C.ink, marginTop: 2 },
  phaseSub: { fontSize: 11, color: C.muted, marginTop: 2 },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: C.line,
    overflow: 'hidden',
    marginBottom: 6,
  },
  progressFill: { height: 4, backgroundColor: C.green, borderRadius: 2 },
  soundRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.white,
    borderRadius: 12,
    padding: 11,
    borderWidth: 1,
    borderColor: C.line,
  },
  soundLabel: { flex: 1, fontSize: 13, color: C.ink },
  lockText: { fontSize: 11, color: C.lavDeep },
  check: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.white,
  },
  checkDone: { backgroundColor: C.green },
  adherenceRow: { flexDirection: 'row', gap: 4, marginTop: 8 },
  adherenceDot: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.line },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  checkbox: { fontSize: 17, color: C.green },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: C.line,
  },
  callButton: {
    backgroundColor: C.greenSoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  deleteText: { fontSize: 11.5, color: C.danger, marginLeft: 8 },
});

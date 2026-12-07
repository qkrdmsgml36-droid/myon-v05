import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import AdSlot from '../AdSlot';
import {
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
import { exportLookbook } from '../report';
import type { DailyLook } from '../store';
import { isValidDate, looksThisMonth, sortByDateDesc, today, uid } from '../store';
import { styleLabel, tagLabel } from '../labels';
import { C, formatDate } from '../theme';

const FREE_LOOKS_PER_MONTH = 10;

const STYLES: { value: string; key: I18nKey }[] = [
  { value: 'daily', key: 'daily.styleDaily' },
  { value: 'work', key: 'daily.styleWork' },
  { value: 'workout', key: 'daily.styleWorkout' },
  { value: 'outing', key: 'daily.styleOuting' },
  { value: 'other', key: 'daily.styleOther' },
];

const TAGS: { value: string; key: I18nKey }[] = [
  { value: 'top', key: 'daily.tagTop' },
  { value: 'bottom', key: 'daily.tagBottom' },
  { value: 'dress', key: 'daily.tagDress' },
  { value: 'outer', key: 'daily.tagOuter' },
  { value: 'sports', key: 'daily.tagSports' },
  { value: 'shoes', key: 'daily.tagShoes' },
  { value: 'bag', key: 'daily.tagBag' },
  { value: 'acc', key: 'daily.tagAcc' },
];

export default function DailyScreen() {
  const { data, t, lang, isPro, mutate, openPaywall, noteSaved } = useApp();
  const [photo, setPhoto] = useState<string | null>(null);
  const [lookDate, setLookDate] = useState(today());
  const [style, setStyle] = useState('daily');
  const [tags, setTags] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<DailyLook | null>(null);
  const [exporting, setExporting] = useState(false);

  const used = looksThisMonth(data);
  const looks = useMemo(() => sortByDateDesc(data.dailyLooks), [data.dailyLooks]);

  async function pick(camera: boolean) {
    try {
      const permission = camera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(t('daily.permissionTitle'), t('daily.permissionBody'));
        return;
      }
      const result = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.75 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.75 });
      if (!result.canceled && result.assets[0]?.uri) setPhoto(result.assets[0].uri);
    } catch (error) {
      Alert.alert(t('daily.permissionTitle'), String((error as Error).message || error));
    }
  }

  async function saveLook() {
    if (!photo) {
      Alert.alert(t('daily.title'), t('daily.noPhoto'));
      return;
    }
    if (!isValidDate(lookDate)) {
      Alert.alert(t('daily.title'), t('log.dateError'));
      return;
    }
    if (!isPro && used >= FREE_LOOKS_PER_MONTH) {
      openPaywall(t('daily.limitReached', { limit: FREE_LOOKS_PER_MONTH }));
      return;
    }
    setBusy(true);
    try {
      const id = uid();
      let photoUri = photo;
      if (Platform.OS !== 'web') {
        const base = FileSystem.documentDirectory;
        if (!base) throw new Error('no-directory');
        const folder = `${base}dailylooks/`;
        await FileSystem.makeDirectoryAsync(folder, { intermediates: true }).catch(() => {});
        const target = `${folder}${id}.jpg`;
        await FileSystem.copyAsync({ from: photo, to: target });
        photoUri = target;
      }
      await mutate((current) => ({
        ...current,
        dailyLooks: [
          {
            id,
            // v0.4 bug fix: the chosen date is what gets stored, not today().
            date: lookDate,
            // Web build keeps the picked data URI (no writable file system).
            photoUri,
            style,
            note: note.trim(),
            tags,
            createdAt: new Date().toISOString(),
          },
          ...current.dailyLooks,
        ],
      }));
      setPhoto(null);
      setNote('');
      setTags([]);
      setLookDate(today());
      noteSaved();
      Alert.alert(t('daily.title'), t('daily.saved'));
    } catch (error) {
      Alert.alert(t('daily.saveError'), String((error as Error).message || error));
    } finally {
      setBusy(false);
    }
  }

  async function deleteLook(look: DailyLook) {
    await mutate((current) => ({
      ...current,
      dailyLooks: current.dailyLooks.filter((l) => l.id !== look.id),
    }));
    await FileSystem.deleteAsync(look.photoUri, { idempotent: true }).catch(() => {});
    setSelected(null);
  }

  async function lookbook() {
    if (!isPro) {
      openPaywall(t('daily.unlimited'));
      return;
    }
    setExporting(true);
    const ok = await exportLookbook(data, lang);
    setExporting(false);
    if (!ok) Alert.alert(t('daily.title'), t('daily.saveError'));
  }

  return (
    <>
      <Screen bottomInset={24}>
        <H1>{t('daily.title')}</H1>
        <Muted>{t('daily.subtitle')}</Muted>

        <Card style={{ marginTop: 12 }}>
          <View style={styles.rowSpace}>
            <Text style={styles.cardTitle}>{t('daily.date')}</Text>
            {!isPro ? (
              <Text style={styles.limit}>{t('daily.limit', { used, limit: FREE_LOOKS_PER_MONTH })}</Text>
            ) : (
              <ProPill label={t('common.pro')} />
            )}
          </View>

          {photo ? (
            <Image source={{ uri: photo }} style={styles.preview} resizeMode="contain" />
          ) : (
            <View style={[styles.preview, styles.previewEmpty]}>
              <Text style={{ fontSize: 30 }}>🌷</Text>
              <Muted>{t('home.lookEmpty')}</Muted>
            </View>
          )}

          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Button label={t('daily.take')} onPress={() => pick(true)} style={{ flex: 1 }} />
            <Button label={t('daily.pick')} variant="secondary" onPress={() => pick(false)} style={{ flex: 1 }} />
          </View>

          <Field label={`${t('daily.date')} (YYYY-MM-DD)`} value={lookDate} onChangeText={setLookDate} />

          <Text style={styles.label}>{t('daily.style')}</Text>
          <ChipRow>
            {STYLES.map((s) => (
              <Chip key={s.value} label={t(s.key)} active={style === s.value} onPress={() => setStyle(s.value)} />
            ))}
          </ChipRow>

          <Text style={styles.label}>{t('daily.tags')}</Text>
          <ChipRow>
            {TAGS.map((tag) => (
              <Chip
                key={tag.value}
                label={t(tag.key)}
                active={tags.includes(tag.value)}
                onPress={() =>
                  setTags((current) =>
                    current.includes(tag.value)
                      ? current.filter((x) => x !== tag.value)
                      : [...current, tag.value],
                  )
                }
              />
            ))}
          </ChipRow>

          <Field
            label={t('daily.note')}
            value={note}
            onChangeText={setNote}
            placeholder={t('daily.notePlaceholder')}
            multiline
            maxLength={200}
          />

          <Button label={t('daily.save')} onPress={saveLook} loading={busy} />
          {!isPro ? <Muted style={{ marginTop: 8 }}>{t('daily.unlimited')}</Muted> : null}
        </Card>

        <View style={styles.rowSpace}>
          <H2>{t('daily.gridTitle', { n: looks.length })}</H2>
          <Pressable onPress={lookbook} hitSlop={8}>
            <Text style={[styles.link, !isPro && { color: C.muted }]}>
              {t('daily.lookbook')}
              {exporting ? ' …' : ''}
            </Text>
          </Pressable>
        </View>

        {looks.length === 0 ? (
          <Empty text={t('daily.empty')} />
        ) : (
          <View style={styles.grid}>
            {looks.map((look) => (
              <Pressable key={look.id} onPress={() => setSelected(look)} style={styles.tile}>
                <Image source={{ uri: look.photoUri }} style={styles.tileImage} resizeMode="cover" />
                <Text style={styles.tileDate}>{look.date.slice(5)}</Text>
              </Pressable>
            ))}
          </View>
        )}

        <Card tone="lav" style={{ marginTop: 8 }}>
          <Text style={styles.cardTitle}>{t('daily.partnerTitle')}</Text>
          <Muted style={{ marginTop: 4 }}>{t('daily.partnerBody')}</Muted>
        </Card>

        <Muted>{t('daily.storage')}</Muted>

        <AdSlot placement="daily" isPro={isPro} t={t} onPressUpgrade={() => openPaywall()} />
      </Screen>

      <Modal visible={!!selected} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <View style={styles.detailBackdrop}>
          <View style={styles.detailCard}>
            <ScrollView>
              {selected ? (
                <>
                  <Image source={{ uri: selected.photoUri }} style={styles.detailImage} resizeMode="contain" />
                  <Text style={styles.detailDate}>{formatDate(selected.date, lang)}</Text>
                  <Muted>
                    {styleLabel(lang, selected.style)}
                    {selected.tags.length
                      ? ` · ${selected.tags.map((v) => tagLabel(lang, v)).join(', ')}`
                      : ''}
                  </Muted>
                  {selected.note ? <Text style={styles.detailNote}>{selected.note}</Text> : null}
                  <Button
                    label={t('daily.deleteConfirm')}
                    variant="danger"
                    onPress={() =>
                      Alert.alert(t('daily.title'), t('daily.deleteConfirm'), [
                        { text: t('common.cancel'), style: 'cancel' },
                        {
                          text: t('common.delete'),
                          style: 'destructive',
                          onPress: () => deleteLook(selected),
                        },
                      ])
                    }
                  />
                  <Button label={t('common.close')} variant="secondary" onPress={() => setSelected(null)} />
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  rowSpace: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15.5, fontWeight: '700', color: C.ink },
  limit: { fontSize: 11.5, color: C.muted },
  preview: {
    width: '100%',
    height: 200,
    borderRadius: 14,
    marginTop: 10,
    backgroundColor: '#F7F6F2',
  },
  previewEmpty: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: C.ink, marginTop: 6, marginBottom: 8 },
  link: { fontSize: 12, color: C.green, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: { width: '32%', aspectRatio: 0.78 },
  tileImage: { width: '100%', height: '100%', borderRadius: 10, backgroundColor: '#F0F0EA' },
  tileDate: { fontSize: 10, color: C.muted, marginTop: 3 },
  detailBackdrop: { flex: 1, backgroundColor: C.overlay, justifyContent: 'center', padding: 18 },
  detailCard: { backgroundColor: C.bg, borderRadius: 22, padding: 16, maxHeight: '88%' },
  detailImage: { width: '100%', height: 330, borderRadius: 14, backgroundColor: '#F7F6F2' },
  detailDate: { fontSize: 13, color: C.greenDark, fontWeight: '700', marginTop: 12 },
  detailNote: { fontSize: 14, color: C.ink, marginTop: 8, lineHeight: 21 },
});

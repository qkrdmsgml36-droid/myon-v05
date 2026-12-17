import React, { useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import {
  Button,
  Card,
  Divider,
  H1,
  H2,
  Muted,
  ProPill,
  Row,
  Screen,
} from '../components/ui';
import { useApp } from '../AppProviders';
import type { LocaleSetting } from '../i18n';
import { cancelBreathing, cancelMedication } from '../notifications';
import { migrate, replaceAll, today } from '../store';
import { MENO_STAGES } from '../menopause';
import type { MenoStage } from '../menopause';
import { trialDaysLeft, inTrial } from '../monetization';
import { C } from '../theme';

const APP_VERSION = '0.7.0';

export default function SettingsScreen() {
  const {
    data,
    t,
    lang,
    isPro,
    entitlement,
    setLocale,
    openPaywall,
    restore,
    setPreviewPro,
    reset,
    update,
    mutate,
    simulated,
  } = useApp();
  const [busy, setBusy] = useState<string | null>(null);

  const trialLeft = trialDaysLeft(entitlement);

  async function exportData() {
    setBusy('export');
    try {
      if (Platform.OS === 'web') {
        // Web build: no writable cache directory, so the backup downloads as a file.
        const json = JSON.stringify({ version: 3, data }, null, 2);
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `myon-backup-${today()}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
        return;
      }
      const path = `${FileSystem.cacheDirectory}myon-backup-${today()}.json`;
      await FileSystem.writeAsStringAsync(path, JSON.stringify({ version: 3, data }, null, 2));
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(path, { mimeType: 'application/json' });
      } else {
        Alert.alert(t('settings.backupTitle'), t('common.error'));
      }
    } catch (error) {
      Alert.alert(t('settings.backupTitle'), String((error as Error).message || error));
    } finally {
      setBusy(null);
    }
  }

  async function importData() {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
      });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      const text =
        Platform.OS === 'web' && asset.uri.startsWith('data:')
          ? await (await fetch(asset.uri)).text()
          : await FileSystem.readAsStringAsync(asset.uri);
      const parsed = JSON.parse(text) as { data?: unknown };
      const candidate = parsed.data ?? parsed;
      const looksLikeMyon =
        !!candidate && typeof candidate === 'object' && Array.isArray((candidate as { records?: unknown }).records);
      if (!looksLikeMyon) {
        Alert.alert(t('settings.importBtn'), t('settings.importFailed'));
        return;
      }
      Alert.alert(t('settings.importBtn'), t('settings.importConfirm'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.confirm'),
          onPress: async () => {
            for (const med of data.medicines) await cancelMedication(med.notificationId);
            await cancelBreathing(data.safety.breathNotificationIds);
            const next = migrate(candidate);
            await replaceAll(next);
            await update(next);
            Alert.alert(t('settings.importBtn'), t('settings.importDone'));
          },
        },
      ]);
    } catch {
      Alert.alert(t('settings.importBtn'), t('settings.importFailed'));
    }
  }

  function deleteAll() {
    Alert.alert(t('settings.deleteAll'), t('settings.deleteAllConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          for (const med of data.medicines) await cancelMedication(med.notificationId);
          await cancelBreathing(data.safety.breathNotificationIds);
          await reset();
        },
      },
    ]);
  }

  async function doRestore() {
    setBusy('restore');
    const ok = await restore();
    setBusy(null);
    Alert.alert(t('settings.subscription'), ok ? t('settings.restored') : t('settings.restoreEmpty'));
  }

  function manage() {
    const url =
      Platform.OS === 'ios'
        ? 'https://apps.apple.com/account/subscriptions'
        : 'https://play.google.com/store/account/subscriptions';
    Linking.openURL(url).catch(() => openPaywall());
  }

  const languages: { value: LocaleSetting; label: string }[] = [
    { value: 'auto', label: t('settings.languageAuto') },
    { value: 'en', label: t('settings.languageEn') },
    { value: 'ko', label: t('settings.languageKo') },
    { value: 'ja', label: t('settings.languageJa') },
    { value: 'zh', label: t('settings.languageZh') },
  ];

  return (
    <Screen bottomInset={24}>
      <H1>{t('settings.title')}</H1>

      <H2>{t('settings.language')}</H2>
      <Card>
        {languages.map((option, index) => {
          const active = data.settings.locale === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => setLocale(option.value)}
              style={[styles.langRow, index < languages.length - 1 && styles.langRowBorder]}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.langLabel, active && { color: C.greenDark, fontWeight: '700' }]}>
                {option.label}
              </Text>
              {active ? <Text style={{ color: C.green, fontWeight: '800' }}>✓</Text> : null}
            </Pressable>
          );
        })}
      </Card>

      <H2>{t('settings.stageTitle')}</H2>
      <Card>
        <Muted style={{ marginBottom: 10 }}>{t('settings.stageHint')}</Muted>
        <View style={styles.stageRow}>
          {MENO_STAGES.map((stage) => {
            const active = data.settings.menoStage === stage.id;
            return (
              <Pressable
                key={stage.id}
                onPress={() =>
                  mutate((current) => ({
                    ...current,
                    settings: {
                      ...current.settings,
                      menoStage: (active ? '' : stage.id) as MenoStage,
                    },
                  }))
                }
                style={[styles.stageChip, active && styles.stageChipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.stageText, active && { color: C.white }]}>{stage.label[lang]}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <H2>{t('settings.subscription')}</H2>
      <Card>
        <View style={styles.rowSpace}>
          <View>
            <Text style={styles.planName}>{isPro ? t('settings.currentPro') : t('settings.currentFree')}</Text>
            {inTrial(entitlement) && trialLeft !== null ? (
              <Muted>{t('settings.trialLeft', { days: trialLeft })}</Muted>
            ) : null}
            {simulated ? <Text style={styles.devHint}>{t('paywall.devNote')}</Text> : null}
          </View>
          {isPro ? <ProPill label={t('common.pro')} /> : null}
        </View>
        {!isPro ? <Button label={t('settings.upgrade')} variant="gold" onPress={() => openPaywall()} /> : null}
        {isPro ? <Button label={t('settings.manage')} variant="secondary" onPress={manage} /> : null}
        <Button
          label={t('settings.restore')}
          variant="ghost"
          loading={busy === 'restore'}
          onPress={doRestore}
        />
      </Card>

      <H2>{t('settings.developer')}</H2>
      <Card>
        <View style={styles.rowSpace}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={styles.cardTitle}>{t('settings.previewTitle')}</Text>
            <Muted>{t('settings.previewBody')}</Muted>
          </View>
          <Switch
            value={data.settings.proPreview}
            onValueChange={(on) => setPreviewPro(on)}
            trackColor={{ false: C.line, true: '#A9C2B4' }}
            thumbColor={data.settings.proPreview ? C.green : '#F4F4F4'}
          />
        </View>
        <Text style={styles.devHint}>
          {data.settings.proPreview ? t('settings.previewOn') : t('settings.previewOff')}
        </Text>
      </Card>

      <H2>{t('settings.backupTitle')}</H2>
      <Card>
        <Muted>{t('settings.backupBody')}</Muted>
        <Button label={t('settings.export')} onPress={exportData} loading={busy === 'export'} />
        <Button label={t('settings.importBtn')} variant="secondary" onPress={importData} />
      </Card>

      <H2>{t('settings.privacyTitle')}</H2>
      <Card>
        <Muted>{t('settings.privacyBody')}</Muted>
        <Divider />
        <Text style={styles.cardTitle}>{t('settings.notifTitle')}</Text>
        <Muted>{t('settings.notifBody')}</Muted>
        <Divider />
        <Text style={styles.cardTitle}>{t('settings.healthTitle')}</Text>
        <Muted>{t('settings.healthBody')}</Muted>
        <Button label={t('settings.deleteAll')} variant="danger" onPress={deleteAll} />
      </Card>

      <H2>{t('settings.termsTitle')}</H2>
      <Card>
        <Muted>{t('settings.termsBody')}</Muted>
        <Muted style={{ marginTop: 8 }}>{t('settings.emergencyNote')}</Muted>
      </Card>

      <H2>{t('settings.aboutTitle')}</H2>
      <Card>
        <Row label={t('app.name')} value={t('app.subtitle')} />
        <Row label={t('settings.version', { version: APP_VERSION })} value={lang.toUpperCase()} />
        <Muted style={{ marginTop: 10 }}>{t('app.tagline')}</Muted>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowSpace: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 14.5, fontWeight: '700', color: C.ink },
  langRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 13 },
  langRowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  langLabel: { fontSize: 15, color: C.ink },
  planName: { fontSize: 17, fontWeight: '800', color: C.ink },
  devHint: { fontSize: 11, color: C.lavDeep, marginTop: 6 },
  stageRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  stageChip: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.white,
  },
  stageChipActive: { backgroundColor: C.green, borderColor: C.green },
  stageText: { fontSize: 12, color: C.ink },
});

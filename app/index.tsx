import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../src/AppProviders';
import TabBar, { type TabKey } from '../src/components/TabBar';
import CareScreen, { type CareSegment } from '../src/screens/CareScreen';
import DailyScreen from '../src/screens/DailyScreen';
import HomeScreen from '../src/screens/HomeScreen';
import LogScreen from '../src/screens/LogScreen';
import SettingsScreen from '../src/screens/SettingsScreen';
import SymptomScreen from '../src/screens/SymptomScreen';
import { C } from '../src/theme';

export default function Index() {
  const { loaded, warning, t } = useApp();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabKey>('home');
  const [careSegment, setCareSegment] = useState<CareSegment>('breath');
  const [logAddOpen, setLogAddOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (warning) setNotice(warning === 'restored-backup' ? t('app.restoredBackup') : t('app.readError'));
  }, [warning, t]);

  function goCare(segment: CareSegment) {
    setCareSegment(segment);
    setTab('care');
  }

  if (!loaded) {
    return (
      <View style={[styles.loading, { paddingTop: insets.top }]}>
        <Text style={styles.loadingText}>{t('app.loading')}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.page, { paddingTop: insets.top }]}>
      {notice ? (
        <Pressable onPress={() => setNotice(null)} style={styles.notice} accessibilityRole="button">
          <Text style={styles.noticeText}>{notice}</Text>
          <Text style={styles.noticeClose}>✕</Text>
        </Pressable>
      ) : null}

      <View style={{ flex: 1 }}>
        {tab === 'home' ? (
          <HomeScreen
            onNavigate={setTab}
            onGoCare={goCare}
            onAddRecord={() => {
              setLogAddOpen(true);
              setTab('log');
            }}
          />
        ) : null}
        {tab === 'care' ? <CareScreen segment={careSegment} onSegmentChange={setCareSegment} /> : null}
        {tab === 'log' ? (
          <LogScreen
            addOpen={logAddOpen}
            onAddOpenChange={setLogAddOpen}
            onOpenSymptoms={() => setTab('symptoms')}
          />
        ) : null}
        {tab === 'symptoms' ? <SymptomScreen onOpenSettings={() => setTab('settings')} /> : null}
        {tab === 'daily' ? <DailyScreen /> : null}
        {tab === 'settings' ? <SettingsScreen /> : null}
      </View>

      <TabBar active={tab} onChange={setTab} t={t} bottomInset={insets.bottom} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.bg },
  loading: { flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: C.muted, fontSize: 14 },
  notice: {
    backgroundColor: '#F6F0E4',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  noticeText: { flex: 1, fontSize: 12, color: '#6B5426', lineHeight: 17 },
  noticeClose: { color: '#6B5426', marginLeft: 10 },
});

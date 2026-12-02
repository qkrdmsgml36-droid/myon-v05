import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Lang } from './i18n';
import { translate } from './i18n';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const next = await Notifications.requestPermissionsAsync();
  return next.granted;
}

export async function scheduleMedication(opts: {
  name: string;
  time: string;
  hideName: boolean;
  lang: Lang;
}): Promise<string> {
  const match = TIME_RE.exec(opts.time);
  if (!match) throw new Error(translate(opts.lang, 'meds.invalid'));

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('medication', {
      name: translate(opts.lang, 'notif.channelMed'),
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  if (!(await ensurePermission())) throw new Error(translate(opts.lang, 'breath.permission'));

  const title = opts.hideName
    ? translate(opts.lang, 'notif.medHidden')
    : translate(opts.lang, 'notif.medTitle', { name: opts.name });
  const body = opts.hideName
    ? translate(opts.lang, 'notif.medBodyHidden')
    : translate(opts.lang, 'notif.medBody', { name: opts.name });

  return Notifications.scheduleNotificationAsync({
    content: { title, body, sound: 'default' },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: Number(match[1]),
      minute: Number(match[2]),
      ...(Platform.OS === 'android' ? { channelId: 'medication' } : {}),
    },
  });
}

export async function cancelMedication(id?: string): Promise<void> {
  if (id) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

export async function scheduleBreathing(times: string[], lang: Lang): Promise<string[]> {
  if (!(await ensurePermission())) throw new Error(translate(lang, 'breath.permission'));

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('breathing', {
      name: translate(lang, 'notif.channelBreath'),
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const ids: string[] = [];
  try {
    for (const time of times) {
      const m = TIME_RE.exec(time);
      if (!m) throw new Error(translate(lang, 'breath.invalidTime'));
      ids.push(
        await Notifications.scheduleNotificationAsync({
          content: {
            title: translate(lang, 'notif.breathTitle'),
            body: translate(lang, 'notif.breathBody'),
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: Number(m[1]),
            minute: Number(m[2]),
            ...(Platform.OS === 'android' ? { channelId: 'breathing' } : {}),
          },
        }),
      );
    }
    return ids;
  } catch (error) {
    for (const id of ids) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    throw error;
  }
}

export async function cancelBreathing(ids: string[]): Promise<void> {
  for (const id of ids) await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
}

/** Local-only trial reminder, scheduled by the paywall when a trial starts. */
export async function scheduleTrialEndNotice(lang: Lang, price: string): Promise<void> {
  if (!(await ensurePermission())) return;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: translate(lang, 'notif.trialTitle'),
      body: translate(lang, 'notif.trialBody', { price }),
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 6 * 86400, repeats: false },
  }).catch(() => {});
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LocaleSetting } from './i18n';
import type { MenoStage } from './menopause';
import { SYMPTOMS, TRIGGERS, isValidTime } from './menopause';

/** Legacy-compatible storage keys (design §4-4: never break existing records). */
export const STORAGE_KEY = 'mayon_native_v1';
export const BACKUP_KEY = 'mayon_native_v1.bak';
export const QUARANTINE_PREFIX = 'mayon_native_v1.corrupt.';

export type RecordKind =
  | 'period'
  | 'menopause'
  | 'hospital'
  | 'meal'
  | 'exercise'
  | 'weight'
  | 'habit'
  | 'mood'
  | 'breath'
  | 'med-taken';

export type RecordItem = {
  id: string;
  kind: RecordKind;
  date: string;
  title: string;
  note: string;
  value?: string;
  createdAt: string;
};

export type Medicine = {
  id: string;
  name: string;
  time: string;
  privateNotification: boolean;
  notificationId?: string;
};

export type DailyLook = {
  id: string;
  date: string;
  photoUri: string;
  style: string;
  note: string;
  tags: string[];
  createdAt: string;
};

export type Contact = { id: string; name: string; phone: string };

/**
 * One menopause symptom the person logged (v0.6).
 * Kept apart from `records` so the doctor summary can count symptoms precisely
 * while the free-form log keeps working exactly as before.
 */
export type SymptomLog = {
  id: string;
  /** Local date, YYYY-MM-DD. */
  date: string;
  /** Id from the static catalogue in `menopause.ts`. */
  symptomId: string;
  /** 0 = logged without a rating, 1 (mild) – 5 (severe). */
  intensity: number;
  /** Local clock time, HH:MM. */
  time: string;
  /** Trigger ids from the static catalogue. */
  triggers: string[];
  note: string;
  createdAt: string;
};

export type Safety = {
  checkIns: string[];
  contacts: Contact[];
  breathTimes: string[];
  breathNotificationIds: string[];
};

export type ProCache = {
  isPro: boolean;
  planId: string | null;
  source: 'store' | 'preview';
  trialEndsAt: string | null;
  expiresAt?: string | null;
  simulated?: boolean;
  checkedAt: string;
};

export type Settings = {
  cycleDays: number;
  periodDays: number;
  goalWeight: string;
  locale: LocaleSetting;
  proPreview: boolean;
  proCache: ProCache | null;
  displayName: string;
  /** Self-reported stage, used only as a line on the doctor summary. */
  menoStage: MenoStage;
};

export type Data = {
  version: 3;
  safety: Safety;
  dailyLooks: DailyLook[];
  records: RecordItem[];
  symptomLogs: SymptomLog[];
  medicines: Medicine[];
  /** Kept from v0.4 for migrations. The registration UI is gone from v0.5. */
  affiliateLinks: { label: string; url: string; category?: string }[];
  settings: Settings;
};

export const initial: Data = {
  version: 3,
  safety: {
    checkIns: [],
    contacts: [],
    breathTimes: ['08:00', '13:00', '21:00'],
    breathNotificationIds: [],
  },
  dailyLooks: [],
  records: [],
  symptomLogs: [],
  medicines: [],
  affiliateLinks: [],
  settings: {
    cycleDays: 28,
    periodDays: 5,
    goalWeight: '',
    locale: 'auto',
    proPreview: false,
    proCache: null,
    displayName: '',
    menoStage: '',
  },
};

export type LoadWarning = 'corrupt' | 'restored-backup' | null;

export type LoadResult = { data: Data; warning: LoadWarning };

/** Set by replaceAll so an import can't be overwritten by a stale backup. */
let skipNextBackup = false;

/** Merge any stored (including v0.3/v0.4) shape into the current model. */
export function migrate(raw: unknown): Data {
  const d = (raw ?? {}) as Partial<Data> & Record<string, unknown>;
  const safety = (d.safety ?? {}) as Partial<Safety>;
  const settings = (d.settings ?? {}) as Partial<Settings> & Record<string, unknown>;
  const medicines = Array.isArray(d.medicines) ? d.medicines : [];
  const records = Array.isArray(d.records)
    ? d.records.filter(
        (r): r is RecordItem => !!r && typeof r.date === 'string' && typeof r.title === 'string',
      )
    : [];
  const rawVersion = typeof d.version === 'number' ? d.version : 2;

  /**
   * v2 kept hot flashes as free-form `menopause` records. Convert them once so the
   * symptom charts, insights and the doctor summary can count them; the original
   * records stay untouched in the log for reading.
   */
  const legacyLogs: SymptomLog[] =
    rawVersion < 3
      ? records
          .filter((r) => r.kind === 'menopause')
          .map((r) => ({
            id: `mig-${r.id}`,
            date: r.date,
            symptomId: 'hot_flash',
            intensity: parseLegacyIntensity(r.value),
            time: '12:00',
            triggers: [],
            note: r.note || '',
            createdAt: r.createdAt,
          }))
      : [];

  return {
    version: 3,
    safety: {
      checkIns: Array.isArray(safety.checkIns) ? safety.checkIns.slice(0, 365) : [],
      contacts: Array.isArray(safety.contacts)
        ? safety.contacts
            .filter((c): c is Contact => !!c && typeof c?.phone === 'string')
            .map((c, i) => ({ id: c.id || `c${i}`, name: c.name || '', phone: c.phone }))
        : [],
      breathTimes:
        Array.isArray(safety.breathTimes) && safety.breathTimes.length === 3
          ? safety.breathTimes
          : initial.safety.breathTimes,
      breathNotificationIds: Array.isArray(safety.breathNotificationIds)
        ? safety.breathNotificationIds
        : [],
    },
    dailyLooks: Array.isArray(d.dailyLooks)
      ? d.dailyLooks.map((l) => ({
          ...l,
          tags: Array.isArray(l.tags) ? l.tags : [],
          note: typeof l.note === 'string' ? l.note : '',
          style: typeof l.style === 'string' ? l.style : 'daily',
        }))
      : [],
    records,
    symptomLogs: [
      ...(Array.isArray(d.symptomLogs) ? d.symptomLogs : [])
        .filter((s): s is SymptomLog => !!s && typeof s.date === 'string' && typeof s.symptomId === 'string')
        .map((s) => ({
          id: s.id || uid(),
          date: s.date,
          symptomId: SYMPTOMS.some((x) => x.id === s.symptomId) ? s.symptomId : 'hot_flash',
          intensity:
            typeof s.intensity === 'number' && s.intensity >= 0 && s.intensity <= 5
              ? Math.round(s.intensity)
              : 0,
          time: typeof s.time === 'string' && isValidTime(s.time) ? s.time : '12:00',
          triggers: Array.isArray(s.triggers) ? s.triggers.filter((t) => TRIGGERS.some((x) => x.id === t)) : [],
          note: typeof s.note === 'string' ? s.note : '',
          createdAt: typeof s.createdAt === 'string' ? s.createdAt : new Date().toISOString(),
        })),
      ...legacyLogs,
    ],
    medicines: medicines
      .filter((m): m is Medicine => !!m && typeof m.name === 'string')
      .map((m) => ({
        id: m.id || uid(),
        name: m.name,
        time: /^([01]\d|2[0-3]):[0-5]\d$/.test(m.time) ? m.time : '08:00',
        privateNotification: !!m.privateNotification,
        notificationId: m.notificationId,
      })),
    affiliateLinks: Array.isArray(d.affiliateLinks) ? d.affiliateLinks : [],
    settings: {
      cycleDays:
        typeof settings.cycleDays === 'number' && settings.cycleDays >= 15 && settings.cycleDays <= 90
          ? settings.cycleDays
          : 28,
      periodDays:
        typeof settings.periodDays === 'number' && settings.periodDays >= 1 && settings.periodDays <= 15
          ? settings.periodDays
          : 5,
      goalWeight: typeof settings.goalWeight === 'string' ? settings.goalWeight : '',
      locale:
        settings.locale === 'ko' ||
        settings.locale === 'en' ||
        settings.locale === 'ja' ||
        settings.locale === 'zh' ||
        settings.locale === 'auto'
          ? settings.locale
          : 'auto',
      proPreview: settings.proPreview === true,
      proCache:
        settings.proCache && typeof settings.proCache === 'object'
          ? (settings.proCache as ProCache)
          : null,
      displayName: typeof settings.displayName === 'string' ? settings.displayName : '',
      menoStage:
        settings.menoStage === 'peri' ||
        settings.menoStage === 'meno' ||
        settings.menoStage === 'post' ||
        settings.menoStage === 'unsure'
          ? settings.menoStage
          : '',
    },
  };
}

function parseLegacyIntensity(value: string | undefined): number {
  if (!value) return 0;
  const match = value.match(/[1-5]/);
  return match ? Number(match[0]) : 0;
}

/**
 * Load with a real safety net (v0.4 fix):
 * - Never overwrite a damaged payload with `initial`.
 * - The unreadable payload is quarantined under a timestamped key, the last good
 *   `.bak` copy is restored if it parses, and the caller is told what happened.
 */
export async function load(): Promise<LoadResult> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return { data: initial, warning: null };

  try {
    return { data: migrate(JSON.parse(raw)), warning: null };
  } catch {
    // 1. Keep the damaged original, untouched.
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      await AsyncStorage.setItem(QUARANTINE_PREFIX + stamp, raw);
    } catch {
      // quarantine is best-effort; never block startup on it
    }

    // 2. Try the rolling backup.
    const bak = await AsyncStorage.getItem(BACKUP_KEY);
    if (bak) {
      try {
        return { data: migrate(JSON.parse(bak)), warning: 'restored-backup' };
      } catch {
        // fall through
      }
    }

    // 3. Nothing readable: start from initial, but the original is still stored.
    return { data: initial, warning: 'corrupt' };
  }
}

/**
 * Save, keeping the previous readable payload as `.bak`.
 * A backup is written on every save so the copy on disk is always the state from
 * just before the latest change — that is what makes a corrupt write recoverable.
 * The previous value is parsed first, so a corrupt payload can never overwrite a
 * good backup.
 */
export async function save(d: Data): Promise<void> {
  const json = JSON.stringify(d);
  if (!skipNextBackup) {
    try {
      const prev = await AsyncStorage.getItem(STORAGE_KEY);
      if (prev) {
        try {
          JSON.parse(prev);
          await AsyncStorage.setItem(BACKUP_KEY, prev);
        } catch {
          // don't back up a corrupt value over a good one
        }
      }
    } catch {
      // backup is best-effort; the write below still runs
    }
  }
  skipNextBackup = false;
  await AsyncStorage.setItem(STORAGE_KEY, json);
}

export async function replaceAll(d: Data): Promise<void> {
  // Restoring a backup replaces the whole state; the pre-restore payload is not
  // a useful "last good copy", so skip one backup write.
  skipNextBackup = true;
  await save(d);
}

/**
 * "Delete all" really deletes: the live payload, the rolling backup and any
 * quarantined corrupt copies are removed together, then a clean state is written.
 * (A leftover .bak with symptoms and contacts would defeat the purpose.)
 */
export async function clearAll(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const mine = keys.filter(
    (k) => k === STORAGE_KEY || k === BACKUP_KEY || k.startsWith(QUARANTINE_PREFIX),
  );
  if (mine.length) await AsyncStorage.multiRemove(mine);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
}

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function today(): string {
  return toDateString(new Date());
}

export function toDateString(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setDate(d.getDate() + days);
  return toDateString(d);
}

export function nextPeriod(last: string, cycleDays: number): string {
  return addDays(last, cycleDays);
}

export function daysUntil(dateStr: string): number | null {
  const target = new Date(dateStr + 'T12:00:00');
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  return Math.round((target.getTime() - start.getTime()) / 86400000);
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return !Number.isNaN(new Date(value + 'T12:00:00').getTime());
}

export function monthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function looksThisMonth(data: Data, reference = today()): number {
  const key = monthKey(reference);
  return data.dailyLooks.filter((l) => monthKey(l.date) === key).length;
}

export function withinDays(dateStr: string, days: number): boolean {
  const d = new Date(dateStr + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return false;
  const diff = (Date.now() - d.getTime()) / 86400000;
  return diff >= -1 && diff <= days;
}

export function sortByDateDesc<T extends { date: string; createdAt: string }>(items: T[]): T[] {
  return items
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

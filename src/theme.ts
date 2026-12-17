// MYON v0.5 — visual tokens.
// v0.4's sage / cream / lavender palette is kept exactly, so existing screens and
// the brand's calm tone carry over into the new 5-tab structure.

export const C = {
  bg: '#FAF9F5',
  card: '#FFFFFF',
  green: '#527C6D',
  greenDark: '#3F6154',
  greenSoft: '#EAF1E9',
  ink: '#293C35',
  muted: '#718078',
  line: '#E0E7DF',
  lav: '#F0EBF7',
  lavDeep: '#7A6A96',
  danger: '#A35A5A',
  gold: '#B08B4F',
  placeholder: '#9DAAA1',
  white: '#FFFFFF',
  overlay: 'rgba(23,32,28,0.45)',
} as const;

export const R = {
  card: 20,
  button: 14,
  chip: 20,
  sheet: 24,
} as const;

export const F = {
  h1: 24,
  h2: 18,
  h3: 16,
  body: 15,
  small: 13,
  tiny: 11,
} as const;

export const shadow = {
  shadowColor: '#1D2A24',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.06,
  shadowRadius: 12,
  elevation: 2,
} as const;

/** Locale tag for Intl — Korean, Japanese and Chinese each get their own format. */
function intlOf(locale: string): string {
  const low = (locale || '').toLowerCase();
  if (low.startsWith('ko')) return 'ko-KR';
  if (low.startsWith('ja')) return 'ja-JP';
  if (low.startsWith('zh')) return 'zh-CN';
  return 'en-US';
}

/** Localized number/date formatting helpers (Intl is available in Hermes/Expo Go). */
export function formatDate(dateStr: string, locale: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  if (Number.isNaN(d.getTime())) return dateStr;
  try {
    return new Intl.DateTimeFormat(intlOf(locale), {
      month: 'short',
      day: 'numeric',
      weekday: 'short',
    }).format(d);
  } catch {
    return dateStr;
  }
}

export function formatLongDate(d: Date, locale: string): string {
  try {
    return new Intl.DateTimeFormat(intlOf(locale), {
      month: 'long',
      day: 'numeric',
      weekday: 'long',
    }).format(d);
  } catch {
    return d.toDateString();
  }
}

export function formatPrice(amount: number, currency: 'USD' | 'KRW', locale: string): string {
  try {
    return new Intl.NumberFormat(intlOf(locale), {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'KRW' ? 0 : 2,
    }).format(amount);
  } catch {
    return currency === 'USD' ? `$${amount}` : `₩${amount}`;
  }
}

import type { I18nKey, Lang } from './i18n';
import { translate } from './i18n';

/**
 * Stored look values are stable English ids ('daily', 'top'…) so the same record
 * reads correctly in either language. v0.4 stored Korean labels; those fall through
 * unchanged, which keeps old photos readable.
 */
const STYLE_KEYS: Record<string, I18nKey> = {
  daily: 'daily.styleDaily',
  work: 'daily.styleWork',
  workout: 'daily.styleWorkout',
  outing: 'daily.styleOuting',
  other: 'daily.styleOther',
};

const TAG_KEYS: Record<string, I18nKey> = {
  top: 'daily.tagTop',
  bottom: 'daily.tagBottom',
  dress: 'daily.tagDress',
  outer: 'daily.tagOuter',
  sports: 'daily.tagSports',
  shoes: 'daily.tagShoes',
  bag: 'daily.tagBag',
  acc: 'daily.tagAcc',
};

export function styleLabel(lang: Lang, value: string): string {
  const key = STYLE_KEYS[value];
  return key ? translate(lang, key) : value;
}

export function tagLabel(lang: Lang, value: string): string {
  const key = TAG_KEYS[value];
  return key ? translate(lang, key) : value;
}

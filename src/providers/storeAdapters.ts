import type { AdsAdapter, PurchasesAdapter } from '../monetization';
import type { Lang } from '../i18n';

/**
 * Store-build adapter factory.
 *
 * In the Expo Go preview these return `null`, which keeps every native module out of
 * the bundle (no RevenueCat / AdMob import = no crash in Expo Go). The app then uses
 * the preview purchase adapter and placeholder banners.
 *
 * To switch to a real store build:
 *  1. See `revenuecat.ts.example` and `admob.ts.example` in this folder.
 *  2. Install the packages and write the real adapters.
 *  3. Return them from the two functions below.
 */
export function createStorePurchases(_lang: Lang): PurchasesAdapter | null {
  return null;
}

export function createStoreAds(): AdsAdapter | null {
  return null;
}

/**
 * Store-build configuration.
 *
 * Everything the app needs to become a paid app lives in this one file, so the
 * Expo Go preview never imports a native module.
 *
 * To ship a store build (see README "Store build"):
 *  1. `npx expo install react-native-purchases react-native-google-mobile-ads`
 *  2. Fill in `revenueCatApiKey` (ad ids are already filled in below).
 *  3. Replace `src/providers/storeAdapters.ts` with `revenuecat.ts.example` +
 *     `admob.ts.example` (instructions are inside those files).
 * Until then the app runs fully in Expo Go with the same plans, trial, paywall and
 * ad slots — the only difference is that no money moves and banners are placeholders.
 */
export const MONETIZATION_CONFIG = {
  /** 'appl_…' for iOS, 'goog_…' for Android. Empty = preview mode. */
  revenueCatApiKey: '',
  entitlementId: 'pro',
  offeringId: 'default',

  /** Product ids created in App Store Connect / Play Console (design §5-6). */
  productIds: {
    weekly: 'myon_weekly_499',
    monthly: 'myon_monthly_999',
    annual: 'myon_annual_3999',
  },

  ads: {
    /**
     * AdMob app ids — also needed as `react-native-google-mobile-ads` plugin props in
     * app.json for a store build:
     *   ["react-native-google-mobile-ads", { "iosAppId": …, "androidAppId": … }]
     * Publisher: pub-8855864910262526 (MYON AdMob account, created 2026-12-04).
     */
    appIdIos: 'ca-app-pub-8855864910262526~5456567038',
    appIdAndroid: 'ca-app-pub-8855864910262526~5264995349',
    /**
     * AdMob issues a separate unit id for each app (platform), so every slot has an
     * iOS and an Android id. Use `adUnitsFor(Platform.OS)` — never hardcode one set.
     */
    unitsIos: {
      homeBanner: 'ca-app-pub-8855864910262526/6658415179',
      logBanner: 'ca-app-pub-8855864910262526/5073423658',
      dailyBanner: 'ca-app-pub-8855864910262526/3512929975',
      saveInterstitial: 'ca-app-pub-8855864910262526/4634439957',
      rewardedReport: 'ca-app-pub-8855864910262526/6003809056',
      rewardedTheme: 'ca-app-pub-8855864910262526/9416440453',
    },
    unitsAndroid: {
      homeBanner: 'ca-app-pub-8855864910262526/6466843483',
      logBanner: 'ca-app-pub-8855864910262526/7124871924',
      dailyBanner: 'ca-app-pub-8855864910262526/2851032101',
      saveInterstitial: 'ca-app-pub-8855864910262526/5620218565',
      rewardedReport: 'ca-app-pub-8855864910262526/9312051566',
      rewardedTheme: 'ca-app-pub-8855864910262526/6898088322',
    },
    /** Google's test unit; useful before real units exist. */
    useTestUnits: true,
    interstitial: { minSecondsBetween: 180, maxPerDay: 2 },
  },

  /** Deep links shown on the paywall. */
  termsUrl: 'https://qkrdmsgml36-droid.github.io/myon-v05/terms.html',
  privacyUrl: 'https://qkrdmsgml36-droid.github.io/myon-v05/privacy.html',
  supportEmail: 'qkrdmsgml36@gmail.com',
} as const;

export type AdPlatform = 'ios' | 'android';
export type AdSlot =
  | 'homeBanner'
  | 'logBanner'
  | 'dailyBanner'
  | 'saveInterstitial'
  | 'rewardedReport'
  | 'rewardedTheme';
export type AdUnitSet = Record<AdSlot, string>;

/** The ad unit ids that belong to the platform the app was built for. */
export function adUnitsFor(platform: AdPlatform): AdUnitSet {
  return platform === 'android'
    ? MONETIZATION_CONFIG.ads.unitsAndroid
    : MONETIZATION_CONFIG.ads.unitsIos;
}

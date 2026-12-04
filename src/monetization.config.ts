/**
 * Store-build configuration.
 *
 * Everything the app needs to become a paid app lives in this one file, so the
 * Expo Go preview never imports a native module.
 *
 * To ship a store build (see README "Store build"):
 *  1. `npx expo install react-native-purchases react-native-google-mobile-ads`
 *  2. Fill in `revenueCatApiKey` and the AdMob unit ids below.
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
    /** AdMob app ids — also required in app.json for a store build. */
    appIdIos: '',
    appIdAndroid: '',
    units: {
      homeBanner: '',
      logBanner: '',
      dailyBanner: '',
      saveInterstitial: '',
      rewardedReport: '',
      rewardedTheme: '',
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

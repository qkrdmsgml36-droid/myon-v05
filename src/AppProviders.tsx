import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert } from 'react-native';
import {
  type Data,
  type LoadWarning,
  clearAll,
  initial,
  load,
  save,
} from './store';
import {
  type Lang,
  type LocaleSetting,
  type Translator,
  makeTranslator,
  resolveLang,
  translate,
} from './i18n';
import {
  type Entitlement,
  type Plan,
  type PlanId,
  EMPTY_ENTITLEMENT,
  PreviewPurchasesAdapter,
  cacheFromEntitlement,
  configureAds,
  configurePurchases,
  entitlementFromCache,
  initPurchases,
  isCacheFresh,
  markFirstValuableAction,
  maybeShowInterstitial,
  plansFor,
  purchasePlan,
  purchasesKind,
  restorePurchases,
  storePlans,
} from './monetization';
import { createStoreAds, createStorePurchases } from './providers/storeAdapters';
import PaywallModal from './PaywallModal';

type AppContextValue = {
  data: Data;
  loaded: boolean;
  warning: LoadWarning;
  update: (next: Data) => Promise<void>;
  mutate: (fn: (current: Data) => Data) => Promise<void>;
  reset: () => Promise<void>;

  lang: Lang;
  t: Translator;
  setLocale: (value: LocaleSetting) => Promise<void>;

  isPro: boolean;
  entitlement: Entitlement;
  plans: Plan[];
  simulated: boolean;
  purchase: (planId: PlanId) => Promise<boolean>;
  restore: () => Promise<boolean>;
  setPreviewPro: (on: boolean) => Promise<void>;

  openPaywall: (reason?: string) => void;
  closePaywall: () => void;
  noteSaved: () => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside <AppProvider>');
  return value;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Data>(initial);
  const [loaded, setLoaded] = useState(false);
  const [warning, setWarning] = useState<LoadWarning>(null);
  const [entitlement, setEntitlement] = useState<Entitlement>(EMPTY_ENTITLEMENT);
  const [storePricePlans, setStorePricePlans] = useState<Plan[] | null>(null);
  const [paywall, setPaywall] = useState<{ visible: boolean; reason: string | null }>({
    visible: false,
    reason: null,
  });

  const dataRef = useRef(data);
  dataRef.current = data;

  const update = useCallback(async (next: Data) => {
    dataRef.current = next;
    setData(next);
    try {
      await save(next);
    } catch {
      Alert.alert(
        translate(resolveLang(next.settings.locale), 'common.error'),
        translate(resolveLang(next.settings.locale), 'common.saveFailed'),
      );
    }
  }, []);

  const mutate = useCallback(
    async (fn: (current: Data) => Data) => update(fn(dataRef.current)),
    [update],
  );

  const lang = useMemo(() => resolveLang(data.settings.locale), [data.settings.locale]);
  const t = useMemo(() => makeTranslator(lang), [lang]);
  const plans = useMemo(() => storePricePlans ?? plansFor(lang), [storePricePlans, lang]);

  // Boot: load data, wire the store adapters (null in Expo Go), restore entitlement.
  useEffect(() => {
    let mounted = true;
    (async () => {
      let result;
      try {
        result = await load();
      } catch {
        // Storage itself failed (not the payload): keep the app usable.
        result = { data: initial, warning: 'corrupt' as const };
      }
      if (!mounted) return;
      dataRef.current = result.data;
      setData(result.data);
      setWarning(result.warning);
      setLoaded(true);

      const bootLang = resolveLang(result.data.settings.locale);
      const storePurchases = createStorePurchases(bootLang);
      if (storePurchases) configurePurchases(storePurchases);
      else configurePurchases(new PreviewPurchasesAdapter(bootLang));
      configureAds(createStoreAds());

      await initPurchases();
      if (!mounted) return;

      if (!result.data.settings.proPreview) {
        const cache = result.data.settings.proCache;
        if (isCacheFresh(cache)) setEntitlement(entitlementFromCache(cache));
        if (storePurchases) {
          try {
            const fresh = await storePurchases.getEntitlement();
            if (fresh && mounted) {
              setEntitlement(fresh);
              const cached = cacheFromEntitlement(fresh);
              if (cached) {
                const next: Data = {
                  ...result.data,
                  settings: { ...result.data.settings, proCache: cached },
                };
                dataRef.current = next;
                setData(next);
                save(next).catch(() => {});
              }
            }
          } catch {
            // offline — stay with the cached entitlement
          }
        }
      }

      try {
        const real = await storePlans(bootLang);
        if (real && mounted) setStorePricePlans(real);
      } catch {
        // keep catalogue prices
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const isPro = entitlement.isPro || data.settings.proPreview;

  const setLocale = useCallback(
    async (value: LocaleSetting) => {
      await mutate((current) => ({ ...current, settings: { ...current.settings, locale: value } }));
    },
    [mutate],
  );

  const purchase = useCallback(
    async (planId: PlanId): Promise<boolean> => {
      try {
        const next = await purchasePlan(planId);
        setEntitlement(next);
        if (next.isPro) {
          await mutate((current) => ({
            ...current,
            settings: {
              ...current.settings,
              proCache: cacheFromEntitlement(next),
            },
          }));
        }
        return next.isPro;
      } catch {
        return false;
      }
    },
    [mutate],
  );

  const restore = useCallback(async (): Promise<boolean> => {
    try {
      const restored = await restorePurchases();
      if (restored && restored.isPro) {
        setEntitlement(restored);
        await mutate((current) => ({
          ...current,
          settings: { ...current.settings, proCache: cacheFromEntitlement(restored) },
        }));
        return true;
      }
      const cache = dataRef.current.settings.proCache;
      if (isCacheFresh(cache)) {
        setEntitlement(entitlementFromCache(cache));
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [mutate]);

  const setPreviewPro = useCallback(
    async (on: boolean) => {
      await mutate((current) => ({
        ...current,
        settings: { ...current.settings, proPreview: on },
      }));
      if (!on) {
        const cache = dataRef.current.settings.proCache;
        setEntitlement(isCacheFresh(cache) ? entitlementFromCache(cache) : EMPTY_ENTITLEMENT);
      }
    },
    [mutate],
  );

  const reset = useCallback(async () => {
    await clearAll();
    dataRef.current = initial;
    setData(initial);
  }, []);

  const openPaywall = useCallback((reason?: string) => {
    setPaywall({ visible: true, reason: reason ?? null });
  }, []);
  const closePaywall = useCallback(() => setPaywall((p) => ({ ...p, visible: false })), []);

  const noteSaved = useCallback(() => {
    markFirstValuableAction();
    if (dataRef.current.records.length >= 2) void maybeShowInterstitial(isPro);
  }, [isPro]);

  const value: AppContextValue = {
    data,
    loaded,
    warning,
    update,
    mutate,
    reset,
    lang,
    t,
    setLocale,
    isPro,
    entitlement,
    plans,
    simulated: purchasesKind() === 'preview',
    purchase,
    restore,
    setPreviewPro,
    openPaywall,
    closePaywall,
    noteSaved,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
      <PaywallModal
        visible={paywall.visible}
        onClose={closePaywall}
        lang={lang}
        t={t}
        plans={plans}
        isPro={isPro}
        simulated={value.simulated}
        reason={paywall.reason}
        onPurchase={purchase}
        onRestore={restore}
      />
    </AppContext.Provider>
  );
}

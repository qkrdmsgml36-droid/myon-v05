import type { ComponentType } from 'react';
import { Platform } from 'react-native';
import { MONETIZATION_CONFIG, adUnitsFor } from './monetization.config';
import type { Lang } from './i18n';
import type { ProCache } from './store';
import { today } from './store';

/**
 * Monetization layer.
 *
 * The UI only ever talks to this module. Persistence of the entitlement happens in
 * `Data.settings.proCache`, so a purchased Pro survives a restart, and the app keeps
 * working offline with the last known state for 7 days (design §5-6).
 */

export type PlanId = 'weekly' | 'monthly' | 'annual';
export type Period = 'week' | 'month' | 'year';

export type Plan = {
  id: PlanId;
  productId: string;
  /** Display fallback price. The store's own price replaces it on a real build. */
  amount: number;
  currency: 'USD' | 'KRW';
  period: Period;
  trialDays: number;
  /** Percent saved versus paying monthly for a year (annual only). */
  savings: number | null;
};

export type Entitlement = {
  isPro: boolean;
  planId: PlanId | null;
  trialEndsAt: string | null;
  expiresAt: string | null;
  source: 'none' | 'store' | 'preview';
  /** True while running in Expo Go / preview — no real charge happened. */
  simulated: boolean;
};

export const EMPTY_ENTITLEMENT: Entitlement = {
  isPro: false,
  planId: null,
  trialEndsAt: null,
  expiresAt: null,
  source: 'none',
  simulated: false,
};

const USD: Record<PlanId, number> = { weekly: 4.99, monthly: 9.99, annual: 39.99 };
const KRW: Record<PlanId, number> = { weekly: 6500, monthly: 12000, annual: 45000 };

/** 67% for USD (9.99×12 → 39.99), 69% for KRW (12,000×12 → 45,000). */
export function savingsPercent(id: PlanId, amount: number, currency: 'USD' | 'KRW'): number | null {
  if (id !== 'annual') return null;
  const monthly = (currency === 'USD' ? USD : KRW).monthly;
  return Math.round((1 - amount / (monthly * 12)) * 100);
}

export function plansFor(lang: Lang): Plan[] {
  // Korean store pricing is shown in KRW; every other language (English, Japanese,
  // Chinese) shows the USD catalogue price until the store returns its own localized
  // price (App Store Connect / Play Console set the JPY and CNY tiers, and the store
  // adapter replaces this for a real build).
  const currency: 'USD' | 'KRW' = lang === 'ko' ? 'KRW' : 'USD';
  const amounts = currency === 'USD' ? USD : KRW;
  const ids: PlanId[] = ['annual', 'monthly', 'weekly'];
  return ids.map((id) => ({
    id,
    productId: MONETIZATION_CONFIG.productIds[id],
    amount: amounts[id],
    currency,
    period: id === 'weekly' ? 'week' : id === 'monthly' ? 'month' : 'year',
    trialDays: id === 'annual' ? 7 : 0,
    savings: savingsPercent(id, amounts[id], currency),
  }));
}

export function planById(lang: Lang, id: PlanId): Plan {
  const found = plansFor(lang).find((p) => p.id === id);
  return found ?? plansFor(lang)[0];
}

/* ------------------------------------------------------------------ *
 * Purchase adapters
 * ------------------------------------------------------------------ */

export interface PurchasesAdapter {
  readonly kind: 'store' | 'preview';
  init(): Promise<void>;
  getEntitlement(): Promise<Entitlement | null>;
  purchase(planId: PlanId): Promise<Entitlement>;
  restore(): Promise<Entitlement | null>;
  /** Optional: real store prices for paywall display. */
  getPlans?(lang: Lang): Promise<Plan[] | null>;
}

function plusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysBetween(fromIsoDate: string, to: Date = new Date()): number {
  const from = new Date(fromIsoDate + 'T12:00:00').getTime();
  const toMid = new Date(to.getFullYear(), to.getMonth(), to.getDate(), 12).getTime();
  return Math.round((from - toMid) / 86400000);
}

/**
 * Expo Go / preview adapter.
 *
 * It walks the exact same flow as the store adapter — select plan, confirm,
 * start trial, persist — without charging anything. Annual starts a 7-day trial,
 * weekly/monthly activate immediately, just like the real products.
 */
export class PreviewPurchasesAdapter implements PurchasesAdapter {
  readonly kind = 'preview' as const;
  private lang: Lang = 'en';

  constructor(lang: Lang = 'en') {
    this.lang = lang;
  }

  async init(): Promise<void> {}

  async getEntitlement(): Promise<Entitlement | null> {
    return null;
  }

  async purchase(planId: PlanId): Promise<Entitlement> {
    const plan = planById(this.lang, planId);
    const trialEndsAt = plan.trialDays > 0 ? plusDays(plan.trialDays) : null;
    const expiresAt = plusDays(plan.trialDays > 0 ? plan.trialDays : plan.period === 'year' ? 365 : plan.period === 'month' ? 30 : 7);
    return {
      isPro: true,
      planId,
      trialEndsAt,
      expiresAt,
      source: 'store',
      simulated: true,
    };
  }

  async restore(): Promise<Entitlement | null> {
    return null;
  }
}

let adapter: PurchasesAdapter = new PreviewPurchasesAdapter();
let adsAdapter: AdsAdapter | null = null;

export function configurePurchases(next: PurchasesAdapter): void {
  adapter = next;
}

export function configureAds(next: AdsAdapter | null): void {
  adsAdapter = next;
}

export function purchasesKind(): 'store' | 'preview' {
  return adapter.kind;
}

export async function initPurchases(): Promise<void> {
  try {
    await adapter.init();
  } catch {
    // A store adapter that fails to boot falls back to preview behaviour.
    adapter = new PreviewPurchasesAdapter();
  }
}

export async function purchasePlan(planId: PlanId): Promise<Entitlement> {
  return adapter.purchase(planId);
}

export async function restorePurchases(): Promise<Entitlement | null> {
  return adapter.restore();
}

export async function storePlans(lang: Lang): Promise<Plan[] | null> {
  try {
    return adapter.getPlans ? await adapter.getPlans(lang) : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ *
 * Entitlement ⇄ persisted cache
 * ------------------------------------------------------------------ */

const CACHE_GRACE_DAYS = 7;

export function entitlementFromCache(cache: ProCache | null): Entitlement {
  if (!cache || !cache.isPro) return EMPTY_ENTITLEMENT;
  if (cache.source === 'preview') {
    return {
      isPro: true,
      planId: (cache.planId as PlanId | null) ?? 'annual',
      trialEndsAt: cache.trialEndsAt,
      expiresAt: null,
      source: 'preview',
      simulated: true,
    };
  }
  // A trial that has ended (and was never converted) is no longer Pro offline.
  const expired = cache.expiresAt ? daysBetween(cache.expiresAt) < 0 : false;
  return {
    isPro: !expired,
    planId: (cache.planId as PlanId | null) ?? 'annual',
    trialEndsAt: cache.trialEndsAt,
    expiresAt: cache.expiresAt ?? null,
    source: 'store',
    simulated: cache.simulated === true,
  };
}

export function cacheFromEntitlement(e: Entitlement): ProCache | null {
  if (!e.isPro) return null;
  return {
    isPro: true,
    planId: e.planId,
    source: e.source === 'preview' ? 'preview' : 'store',
    trialEndsAt: e.trialEndsAt,
    expiresAt: e.expiresAt,
    simulated: e.simulated,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Offline grace: a store entitlement stays valid for 7 days after the last
 * successful check; a preview toggle never expires.
 */
export function isCacheFresh(cache: ProCache | null): boolean {
  if (!cache || !cache.isPro) return false;
  if (cache.source === 'preview') return true;
  const checked = new Date(cache.checkedAt).getTime();
  if (Number.isNaN(checked)) return false;
  return Date.now() - checked < CACHE_GRACE_DAYS * 86400000;
}

export function trialDaysLeft(e: Entitlement): number | null {
  if (!e.trialEndsAt) return null;
  const left = daysBetween(e.trialEndsAt);
  return left >= 0 ? left : 0;
}

/** True only while the free trial is still running (not yet charged). */
export function inTrial(e: Entitlement): boolean {
  if (!e.isPro || !e.trialEndsAt) return false;
  const left = trialDaysLeft(e);
  return left !== null && left > 0;
}

/* ------------------------------------------------------------------ *
 * Ads
 * ------------------------------------------------------------------ */

export type AdPlacement = 'home' | 'log' | 'daily';

export interface AdsAdapter {
  init(): Promise<void>;
  /** Banner component for a placement, or null if unavailable. */
  bannerFor(placement: AdPlacement): ComponentType<{ style?: unknown; onLoaded?: () => void }> | null;
  showInterstitial?(): Promise<void>;
}

export type AdUnitConfig = { placement: AdPlacement; unitId: string };

export function adUnitFor(placement: AdPlacement): string {
  const units = adUnitsFor(Platform.OS === 'android' ? 'android' : 'ios');
  switch (placement) {
    case 'home':
      return units.homeBanner;
    case 'log':
      return units.logBanner;
    case 'daily':
      return units.dailyBanner;
  }
}

export function bannerFor(placement: AdPlacement) {
  return adsAdapter?.bannerFor(placement) ?? null;
}

export function adsAvailable(): boolean {
  if (!adsAdapter) return false;
  const units = adUnitsFor(Platform.OS === 'android' ? 'android' : 'ios');
  return MONETIZATION_CONFIG.ads.useTestUnits || Object.values(units).some(Boolean);
}

/**
 * Interstitial policy (design §5-5): never on the first session or the first
 * valuable action, at most once every 3 minutes and twice a day, never for Pro,
 * never on Care / breathing / safety screens.
 */
const interstitialState = { day: '', count: 0, lastAt: 0, firstSessionDone: false };

export function canShowInterstitial(isPro: boolean): boolean {
  if (isPro || !adsAdapter?.showInterstitial) return false;
  if (!interstitialState.firstSessionDone) return false;
  const day = today();
  if (interstitialState.day !== day) {
    interstitialState.day = day;
    interstitialState.count = 0;
  }
  if (interstitialState.count >= MONETIZATION_CONFIG.ads.interstitial.maxPerDay) return false;
  return Date.now() - interstitialState.lastAt > MONETIZATION_CONFIG.ads.interstitial.minSecondsBetween * 1000;
}

export async function maybeShowInterstitial(isPro: boolean): Promise<void> {
  if (!canShowInterstitial(isPro) || !adsAdapter?.showInterstitial) return;
  try {
    await adsAdapter.showInterstitial();
    interstitialState.count += 1;
    interstitialState.lastAt = Date.now();
  } catch {
    // ads must never break a save
  }
}

export function markFirstValuableAction(): void {
  interstitialState.firstSessionDone = true;
}

/** Care-tab guard: ad placements are a closed set that excludes Care entirely. */
export function isAdPlacementAllowed(screen: string): boolean {
  return screen === 'home' || screen === 'log' || screen === 'daily';
}

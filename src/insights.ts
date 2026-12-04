// MYON v0.6 — rule-based pattern insights.
//
// Pure functions over the on-device symptom log: no server, no paid API, no
// statistics service. Every sentence here summarises *what was recorded*; none of
// it diagnoses, predicts or recommends treatment. Wording stays at
// "your records show…" so it is safe to read next to a doctor.

import type { Lang } from './i18n';
import { addDays, today } from './store';
import type { SymptomLog } from './store';
import type { SlotId } from './menopause';
import {
  SLEEP_SYMPTOMS,
  TIME_SLOTS,
  VASOMOTOR_IDS,
  slotLabel,
  slotOf,
  slotRangeLabel,
  symptomLabel,
  triggerLabel,
} from './menopause';

export type InsightLine = {
  /** Stable id so a screen can pick its own icon without parsing text. */
  kind: 'logging' | 'timing' | 'intensity' | 'sleep' | 'trigger' | 'top';
  headline: string;
  detail: string;
};

export type Insights = {
  days: number;
  from: string;
  to: string;
  logs: SymptomLog[];
  loggedDays: number;
  totalCount: number;
  hotFlash: number;
  nightSweat: number;
  ratedCount: number;
  avgIntensity: number | null;
  topSlot: { id: SlotId; count: number; total: number } | null;
  intensityTrend: {
    earlier: number;
    later: number;
    delta: number;
    earlierN: number;
    laterN: number;
  } | null;
  sleepLink: {
    sleepDays: number;
    sleepDaysWithHot: number;
    otherDays: number;
    otherDaysWithHot: number;
    rateWith: number;
    rateWithout: number;
  } | null;
  topSymptoms: { id: string; count: number; avgIntensity: number | null }[];
  topTriggers: { id: string; count: number }[];
};

function inWindow(date: string, from: string, to: string): boolean {
  return date >= from && date <= to;
}

function mean(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * @param logs every symptom log on the device
 * @param days 7 or 30 (or 90 for the report) — the window ending today
 * @param ref  injectable "today" so the function stays testable
 */
export function computeInsights(logs: SymptomLog[], days: number, ref = today()): Insights {
  const to = ref;
  const from = addDays(ref, -(days - 1));
  const inRange = logs.filter((l) => inWindow(l.date, from, to));

  const hotLogs = inRange.filter((l) => l.symptomId === 'hot_flash');
  const sweatLogs = inRange.filter((l) => l.symptomId === 'night_sweat');
  const vasomotor = inRange.filter((l) => VASOMOTOR_IDS.includes(l.symptomId));
  const rated = inRange.filter((l) => l.intensity > 0);

  const daySet = new Set(inRange.map((l) => l.date));

  // Most frequent time slot for hot flashes / night sweats.
  let topSlot: Insights['topSlot'] = null;
  if (vasomotor.length) {
    const counts: Record<string, number> = {};
    for (const log of vasomotor) {
      const slot = slotOf(log.time);
      counts[slot] = (counts[slot] ?? 0) + 1;
    }
    const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    if (ranked.length) {
      topSlot = { id: ranked[0][0] as SlotId, count: ranked[0][1], total: vasomotor.length };
    }
  }

  // Intensity trend: first half of the window vs the second half.
  let intensityTrend: Insights['intensityTrend'] = null;
  if (days >= 4) {
    const half = Math.floor(days / 2);
    const mid = addDays(from, half); // second half starts here
    const earlier = hotLogs.filter((l) => l.date < mid && l.intensity > 0).map((l) => l.intensity);
    const later = hotLogs.filter((l) => l.date >= mid && l.intensity > 0).map((l) => l.intensity);
    if (earlier.length >= 2 && later.length >= 2) {
      const a = round1(mean(earlier));
      const b = round1(mean(later));
      intensityTrend = {
        earlier: a,
        later: b,
        delta: round1(b - a),
        earlierN: earlier.length,
        laterN: later.length,
      };
    }
  }

  // Sleep problem days vs other logged days, and how often a hot flash came along.
  let sleepLink: Insights['sleepLink'] = null;
  const allDates: string[] = [];
  for (let i = 0; i < days; i += 1) allDates.push(addDays(from, i));
  const sleepDaySet = new Set(
    inRange.filter((l) => SLEEP_SYMPTOMS.includes(l.symptomId)).map((l) => l.date),
  );
  const hotDaySet = new Set(vasomotor.map((l) => l.date));
  const sleepDays = allDates.filter((d) => sleepDaySet.has(d));
  const otherDays = allDates.filter((d) => daySet.has(d) && !sleepDaySet.has(d));
  if (sleepDays.length >= 3 && otherDays.length >= 3) {
    const sleepDaysWithHot = sleepDays.filter((d) => hotDaySet.has(d)).length;
    const otherDaysWithHot = otherDays.filter((d) => hotDaySet.has(d)).length;
    sleepLink = {
      sleepDays: sleepDays.length,
      sleepDaysWithHot,
      otherDays: otherDays.length,
      otherDaysWithHot,
      rateWith: Math.round((sleepDaysWithHot / sleepDays.length) * 100),
      rateWithout: Math.round((otherDaysWithHot / otherDays.length) * 100),
    };
  }

  const perSymptom = new Map<string, { count: number; rated: number[] }>();
  for (const log of inRange) {
    const entry = perSymptom.get(log.symptomId) ?? { count: 0, rated: [] };
    entry.count += 1;
    if (log.intensity > 0) entry.rated.push(log.intensity);
    perSymptom.set(log.symptomId, entry);
  }
  const topSymptoms = [...perSymptom.entries()]
    .map(([id, entry]) => ({
      id,
      count: entry.count,
      avgIntensity: entry.rated.length ? round1(mean(entry.rated)) : null,
    }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
    .slice(0, 6);

  const perTrigger = new Map<string, number>();
  for (const log of inRange) {
    for (const trigger of log.triggers) {
      if (trigger === 'unknown') continue;
      perTrigger.set(trigger, (perTrigger.get(trigger) ?? 0) + 1);
    }
  }
  const topTriggers = [...perTrigger.entries()]
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
    .slice(0, 3);

  return {
    days,
    from,
    to,
    logs: inRange,
    loggedDays: daySet.size,
    totalCount: inRange.length,
    hotFlash: hotLogs.length,
    nightSweat: sweatLogs.length,
    ratedCount: rated.length,
    avgIntensity: rated.length ? round1(mean(rated.map((l) => l.intensity))) : null,
    topSlot,
    intensityTrend,
    sleepLink,
    topSymptoms,
    topTriggers,
  };
}

/**
 * Turns computed numbers into the three or four sentences the Insight cards show.
 * Kept here (not in the screen) so the same wording can feed the PDF summary.
 */
export function describeInsights(ins: Insights, lang: Lang): InsightLine[] {
  const ko = lang === 'ko';
  const lines: InsightLine[] = [];

  lines.push({
    kind: 'logging',
    headline: ko
      ? `${ins.days}일 중 ${ins.loggedDays}일 기록`
      : `${ins.loggedDays} of ${ins.days} days logged`,
    detail: ko
      ? `증상 기록 ${ins.totalCount}건 · 열감 ${ins.hotFlash}회 · 야간 발한 ${ins.nightSweat}회`
      : `${ins.totalCount} symptom entries · ${ins.hotFlash} hot flashes · ${ins.nightSweat} night sweats`,
  });

  if (ins.topSlot) {
    const slot = ins.topSlot.id;
    lines.push({
      kind: 'timing',
      headline: ko
        ? `${slotLabel('ko', slot)}(${slotRangeLabel('ko', slot)})에 가장 많아요`
        : `Most often in the ${slotLabel('en', slot).toLowerCase()} (${slotRangeLabel('en', slot)})`,
      detail: ko
        ? `열감·야간 발한 ${ins.topSlot.total}건 중 ${ins.topSlot.count}건이 이 시간대에 기록됐습니다.`
        : `${ins.topSlot.count} of ${ins.topSlot.total} hot flash and night sweat entries fell in this window.`,
    });
  }

  if (ins.intensityTrend) {
    const trend = ins.intensityTrend;
    const dir =
      trend.delta <= -0.5 ? (ko ? '낮아졌어요' : 'eased') : trend.delta >= 0.5 ? (ko ? '높아졌어요' : 'rose') : ko ? '비슷해요' : 'held steady';
    const sign = trend.delta > 0 ? '+' : '';
    lines.push({
      kind: 'intensity',
      headline: ko ? `열감 강도는 ${dir}` : `Hot flash intensity ${dir}`,
      detail: ko
        ? `최근 ${Math.ceil(ins.days / 2)}일 평균 ${trend.later}/5, 그 전 ${Math.floor(ins.days / 2)}일 ${trend.earlier}/5 (${sign}${trend.delta}).`
        : `Average ${trend.later}/5 in the last ${Math.ceil(ins.days / 2)} days vs ${trend.earlier}/5 in the ${Math.floor(ins.days / 2)} days before (${sign}${trend.delta}).`,
    });
  }

  if (ins.sleepLink) {
    const link = ins.sleepLink;
    const paired = link.rateWith - link.rateWithout >= 15;
    const close = Math.abs(link.rateWith - link.rateWithout) < 15;
    const headline = ko
      ? paired
        ? '수면이 나쁜 날에 열감도 함께 기록됐어요'
        : close
          ? '수면과 열감은 뚜렷한 차이가 없어요'
          : '수면 문제가 없는 날에 열감이 더 많았어요'
      : paired
        ? 'Hot flashes came with poor-sleep days'
        : close
          ? 'Sleep and hot flashes look similar'
          : 'Hot flashes were more frequent on non-sleep days';
    lines.push({
      kind: 'sleep',
      headline,
      detail: ko
        ? `수면 증상을 기록한 ${link.sleepDays}일 중 ${link.sleepDaysWithHot}일(${link.rateWith}%)에 열감·발한이 있었고, 그렇지 않은 ${link.otherDays}일은 ${link.rateWithout}%였습니다. 기록상 함께 나타난 비율일 뿐 원인을 뜻하지는 않습니다.`
        : `${link.sleepDaysWithHot} of ${link.sleepDays} poor-sleep days (${link.rateWith}%) also had a hot flash or night sweat, vs ${link.rateWithout}% of the other ${link.otherDays} logged days. This is a co-occurrence in your records, not a cause.`,
    });
  }

  if (ins.topTriggers.length) {
    const top = ins.topTriggers[0];
    lines.push({
      kind: 'trigger',
      headline: ko
        ? `${triggerLabel('ko', top.id)}이(가) 가장 자주 함께 기록됐어요`
        : `Most-recorded trigger: ${triggerLabel('en', top.id).toLowerCase()}`,
      detail: ko
        ? `${top.count}회 · 이어서 ${ins.topTriggers
            .slice(1)
            .map((t) => `${triggerLabel('ko', t.id)} ${t.count}회`)
            .join(', ') || '다른 요인 기록 없음'}`
        : `${top.count} times${
            ins.topTriggers.length > 1
              ? ' · then ' +
                ins.topTriggers
                  .slice(1)
                  .map((t) => `${triggerLabel('en', t.id).toLowerCase()} ${t.count}×`)
                  .join(', ')
              : ''
          }`,
    });
  }

  if (ins.topSymptoms.length) {
    const top = ins.topSymptoms[0];
    lines.push({
      kind: 'top',
      headline: ko
        ? `가장 많이 기록한 증상: ${symptomLabel('ko', top.id)}`
        : `Most logged symptom: ${symptomLabel('en', top.id).toLowerCase()}`,
      detail: ko
        ? `${top.count}회${top.avgIntensity ? ` · 평균 강도 ${top.avgIntensity}/5` : ''}`
        : `${top.count} entries${top.avgIntensity ? ` · average intensity ${top.avgIntensity}/5` : ''}`,
    });
  }

  return lines;
}

/** Slot totals for the small timing bars in the Insight card and the PDF. */
export function slotTotals(logs: SymptomLog[]): { id: SlotId; count: number }[] {
  return TIME_SLOTS.map((slot) => ({
    id: slot.id,
    count: logs.filter((l) => VASOMOTOR_IDS.includes(l.symptomId) && slotOf(l.time) === slot.id).length,
  }));
}

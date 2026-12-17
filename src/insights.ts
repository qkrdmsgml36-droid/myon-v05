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
 *
 * Each language owns its own sentence shapes (v0.7): Korean, Japanese and Chinese
 * put the number and the particle in different places, so translating the English
 * templates word for word would read like a machine. The numbers are always the
 * person's own logged values.
 */

type Phrase = {
  loggingHead: (logged: number, days: number) => string;
  loggingDetail: (count: number, hot: number, sweat: number) => string;
  timingHead: (slot: string, range: string) => string;
  timingDetail: (count: number, total: number) => string;
  intensityEased: string;
  intensityRose: string;
  intensitySteady: string;
  intensityHead: (dir: string) => string;
  intensityDetail: (
    later: string,
    laterDays: number,
    earlier: string,
    earlierDays: number,
    delta: string,
  ) => string;
  sleepPaired: string;
  sleepClose: string;
  sleepOther: string;
  sleepDetail: (
    withHot: number,
    sleepDays: number,
    rateWith: number,
    rateWithout: number,
    otherDays: number,
  ) => string;
  triggerHead: (name: string) => string;
  triggerDetail: (count: number, rest: string) => string;
  triggerNone: string;
  topHead: (name: string) => string;
  topDetail: (count: number, avg: number | null) => string;
};

const PHRASES: Record<Lang, Phrase> = {
  en: {
    loggingHead: (logged, days) => `${logged} of ${days} days logged`,
    loggingDetail: (count, hot, sweat) =>
      `${count} symptom entries · ${hot} hot flashes · ${sweat} night sweats`,
    timingHead: (slot, range) => `Most often in the ${slot.toLowerCase()} (${range})`,
    timingDetail: (count, total) =>
      `${count} of ${total} hot flash and night sweat entries fell in this window.`,
    intensityEased: 'eased',
    intensityRose: 'rose',
    intensitySteady: 'held steady',
    intensityHead: (dir) => `Hot flash intensity ${dir}`,
    intensityDetail: (later, laterDays, earlier, earlierDays, delta) =>
      `Average ${later}/5 in the last ${laterDays} days vs ${earlier}/5 in the ${earlierDays} days before (${delta}).`,
    sleepPaired: 'Hot flashes came with poor-sleep days',
    sleepClose: 'Sleep and hot flashes look similar',
    sleepOther: 'Hot flashes were more frequent on non-sleep days',
    sleepDetail: (withHot, sleepDays, rateWith, rateWithout, otherDays) =>
      `${withHot} of ${sleepDays} poor-sleep days (${rateWith}%) also had a hot flash or night sweat, vs ${rateWithout}% of the other ${otherDays} logged days. This is a co-occurrence in your records, not a cause.`,
    triggerHead: (name) => `Most-recorded trigger: ${name.toLowerCase()}`,
    triggerDetail: (count, rest) => `${count} times · ${rest}`,
    triggerNone: 'no other triggers logged',
    topHead: (name) => `Most logged symptom: ${name.toLowerCase()}`,
    topDetail: (count, avg) =>
      `${count} entries${avg ? ` · average intensity ${avg}/5` : ''}`,
  },
  ko: {
    loggingHead: (logged, days) => `${days}일 중 ${logged}일 기록`,
    loggingDetail: (count, hot, sweat) =>
      `증상 기록 ${count}건 · 열감 ${hot}회 · 야간 발한 ${sweat}회`,
    timingHead: (slot, range) => `${slot}(${range})에 가장 많아요`,
    timingDetail: (count, total) =>
      `열감·야간 발한 ${total}건 중 ${count}건이 이 시간대에 기록됐습니다.`,
    intensityEased: '낮아졌어요',
    intensityRose: '높아졌어요',
    intensitySteady: '비슷해요',
    intensityHead: (dir) => `열감 강도는 ${dir}`,
    intensityDetail: (later, laterDays, earlier, earlierDays, delta) =>
      `최근 ${laterDays}일 평균 ${later}/5, 그 전 ${earlierDays}일 ${earlier}/5 (${delta}).`,
    sleepPaired: '수면이 나쁜 날에 열감도 함께 기록됐어요',
    sleepClose: '수면과 열감은 뚜렷한 차이가 없어요',
    sleepOther: '수면 문제가 없는 날에 열감이 더 많았어요',
    sleepDetail: (withHot, sleepDays, rateWith, rateWithout, otherDays) =>
      `수면 증상을 기록한 ${sleepDays}일 중 ${withHot}일(${rateWith}%)에 열감·발한이 있었고, 그렇지 않은 ${otherDays}일은 ${rateWithout}%였습니다. 기록상 함께 나타난 비율일 뿐 원인을 뜻하지는 않습니다.`,
    triggerHead: (name) => `${name}이(가) 가장 자주 함께 기록됐어요`,
    triggerDetail: (count, rest) => `${count}회 · ${rest}`,
    triggerNone: '다른 요인 기록 없음',
    topHead: (name) => `가장 많이 기록한 증상: ${name}`,
    topDetail: (count, avg) => `${count}회${avg ? ` · 평균 강도 ${avg}/5` : ''}`,
  },
  ja: {
    loggingHead: (logged, days) => `${days}日中${logged}日記録`,
    loggingDetail: (count, hot, sweat) =>
      `症状の記録${count}件 · ほてり${hot}回 · 寝汗${sweat}回`,
    timingHead: (slot, range) => `${slot}（${range}）に最も多く記録されています`,
    timingDetail: (count, total) =>
      `ほてり・寝汗${total}件のうち${count}件がこの時間帯に記録されました。`,
    intensityEased: '下がりました',
    intensityRose: '上がりました',
    intensitySteady: 'ほぼ横ばいです',
    intensityHead: (dir) => `ほてりの強さは${dir}`,
    intensityDetail: (later, laterDays, earlier, earlierDays, delta) =>
      `最近${laterDays}日の平均は${later}/5、その前の${earlierDays}日は${earlier}/5（${delta}）。`,
    sleepPaired: '眠りが浅い日にほてりも記録されています',
    sleepClose: '睡眠とほてりに大きな差は見られません',
    sleepOther: '睡眠の症状がない日のほうがほてりが多く記録されています',
    sleepDetail: (withHot, sleepDays, rateWith, rateWithout, otherDays) =>
      `睡眠の症状を記録した${sleepDays}日のうち${withHot}日（${rateWith}%）にほてり・寝汗があり、そうでない${otherDays}日は${rateWithout}%でした。記録上同時に現れた割合で、原因を示すものではありません。`,
    triggerHead: (name) => `${name}が最もよく一緒に記録されています`,
    triggerDetail: (count, rest) => `${count}回 · ${rest}`,
    triggerNone: 'ほかのきっかけの記録はありません',
    topHead: (name) => `最も多い症状: ${name}`,
    topDetail: (count, avg) => `${count}回${avg ? ` · 平均の強さ${avg}/5` : ''}`,
  },
  zh: {
    loggingHead: (logged, days) => `${days} 天中已记录 ${logged} 天`,
    loggingDetail: (count, hot, sweat) =>
      `症状记录 ${count} 条 · 潮热 ${hot} 次 · 盗汗 ${sweat} 次`,
    timingHead: (slot, range) => `最常出现在${slot}（${range}）`,
    timingDetail: (count, total) =>
      `${total} 条潮热和盗汗记录中，有 ${count} 条出现在这个时段。`,
    intensityEased: '有所下降',
    intensityRose: '有所上升',
    intensitySteady: '基本持平',
    intensityHead: (dir) => `潮热强度${dir}`,
    intensityDetail: (later, laterDays, earlier, earlierDays, delta) =>
      `最近 ${laterDays} 天平均 ${later}/5，此前 ${earlierDays} 天为 ${earlier}/5（${delta}）。`,
    sleepPaired: '睡不好的日子也一起记录了潮热',
    sleepClose: '睡眠与潮热没有明显差异',
    sleepOther: '没有睡眠问题的日子潮热更多',
    sleepDetail: (withHot, sleepDays, rateWith, rateWithout, otherDays) =>
      `记录睡眠症状的 ${sleepDays} 天中有 ${withHot} 天（${rateWith}%）同时有潮热或盗汗，其余 ${otherDays} 天为 ${rateWithout}%。这只是记录上的同时出现，并不代表原因。`,
    triggerHead: (name) => `最常同时记录的诱因：${name}`,
    triggerDetail: (count, rest) => `${count} 次 · ${rest}`,
    triggerNone: '没有其他诱因记录',
    topHead: (name) => `记录最多的症状：${name}`,
    topDetail: (count, avg) => `${count} 次${avg ? ` · 平均强度 ${avg}/5` : ''}`,
  },
};

export function describeInsights(ins: Insights, lang: Lang): InsightLine[] {
  const p = PHRASES[lang] ?? PHRASES.en;
  const lines: InsightLine[] = [];

  lines.push({
    kind: 'logging',
    headline: p.loggingHead(ins.loggedDays, ins.days),
    detail: p.loggingDetail(ins.totalCount, ins.hotFlash, ins.nightSweat),
  });

  if (ins.topSlot) {
    const slot = ins.topSlot.id;
    lines.push({
      kind: 'timing',
      headline: p.timingHead(slotLabel(lang, slot), slotRangeLabel(lang, slot)),
      detail: p.timingDetail(ins.topSlot.count, ins.topSlot.total),
    });
  }

  if (ins.intensityTrend) {
    const trend = ins.intensityTrend;
    const dir =
      trend.delta <= -0.5
        ? p.intensityEased
        : trend.delta >= 0.5
          ? p.intensityRose
          : p.intensitySteady;
    const sign = trend.delta > 0 ? '+' : '';
    lines.push({
      kind: 'intensity',
      headline: p.intensityHead(dir),
      detail: p.intensityDetail(
        String(trend.later),
        Math.ceil(ins.days / 2),
        String(trend.earlier),
        Math.floor(ins.days / 2),
        `${sign}${trend.delta}`,
      ),
    });
  }

  if (ins.sleepLink) {
    const link = ins.sleepLink;
    const paired = link.rateWith - link.rateWithout >= 15;
    const close = Math.abs(link.rateWith - link.rateWithout) < 15;
    const headline = paired ? p.sleepPaired : close ? p.sleepClose : p.sleepOther;
    lines.push({
      kind: 'sleep',
      headline,
      detail: p.sleepDetail(
        link.sleepDaysWithHot,
        link.sleepDays,
        link.rateWith,
        link.rateWithout,
        link.otherDays,
      ),
    });
  }

  if (ins.topTriggers.length) {
    const top = ins.topTriggers[0];
    const rest = ins.topTriggers
      .slice(1)
      .map((t) => `${triggerLabel(lang, t.id)} ${t.count}`)
      .join(', ');
    lines.push({
      kind: 'trigger',
      headline: p.triggerHead(triggerLabel(lang, top.id)),
      detail: p.triggerDetail(top.count, rest || p.triggerNone),
    });
  }

  if (ins.topSymptoms.length) {
    const top = ins.topSymptoms[0];
    lines.push({
      kind: 'top',
      headline: p.topHead(symptomLabel(lang, top.id)),
      detail: p.topDetail(top.count, top.avgIntensity),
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

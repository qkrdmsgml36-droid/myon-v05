// MYON v0.7 — Doctor Visit Summary.
//
// Builds a quiet, printable 1–2 page HTML sheet from what the person recorded on
// this device. Everything here is pure string work so the same builder can be
// rendered in the app (expo-print), previewed in a browser and checked by tests.
// No network, no server, no diagnosis: the sheet is a log summary with an explicit
// "not a medical diagnosis" footer.
//
// v0.7: every label and sentence comes from the per-language `RT` table below
// (English / Korean / Japanese / Chinese), so a Japanese or Chinese user hands the
// doctor a sheet written in her own language.

import type { Data, RecordItem, SymptomLog, Medicine } from './store';
import { addDays, sortByDateDesc, today } from './store';
import type { Lang } from './i18n';
import { formatDate } from './theme';
import type { SlotId } from './menopause';
import {
  MENO_STAGES,
  SLEEP_SYMPTOMS,
  SYMPTOMS,
  TIME_SLOTS,
  categoryLabel,
  slotLabel,
  slotOf,
  symptomById,
  symptomLabel,
  triggerLabel,
} from './menopause';
import { computeInsights } from './insights';
import type { Insights } from './insights';

export type ReportOptions = {
  /** The free preview renders demo numbers and a clear SAMPLE banner. */
  sample?: boolean;
};

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pct(part: number, whole: number): string {
  if (!whole) return '—';
  return `${Math.round((part / whole) * 100)}%`;
}

function mean(values: number[]): number {
  if (!values.length) return 0;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

type ReportStrings = {
  sampleName: string;
  sampleBanner: string;
  title: string;
  subtitle: string;
  period: string;
  generated: string;
  sourceLabel: string;
  sourceValue: string;
  /** `(30일)` / `(30 days)` — the day count in the header. */
  periodLength: (days: number) => string;
  fieldName: string;
  fieldStage: string;
  fieldDaysLogged: string;
  fieldPeriodLog: string;
  notEntered: string;
  none: string;
  daysLoggedValue: (logged: number, days: number) => string;
  kpiHot: string;
  kpiSweat: string;
  kpiAvg: string;
  kpiEntries: string;
  kpiInDays: (days: number) => string;
  kpiRated: (n: number) => string;
  kpiOnDays: (n: number) => string;
  h2When: string;
  h2Symptoms: string;
  h2Triggers: string;
  h2Meds: string;
  h2Cycle: string;
  h2Notes: string;
  h2Questions: string;
  thSymptom: string;
  thGroup: string;
  thDays: string;
  thTimes: string;
  thAvg: string;
  thTrigger: string;
  thMedication: string;
  thReminder: string;
  thTaken: string;
  emptySymptoms: string;
  emptyMeds: string;
  emptyTriggers: string;
  emptyNotes: string;
  omitted: (n: number) => string;
  slotHint: (count: number, total: number, slot: string, range: string) => string;
  slotHintNone: string;
  trendLine: (later: string, laterDays: number, earlier: string, earlierDays: number) => string;
  trendLineNone: string;
  sleepLine: (
    withHot: number,
    sleepDays: number,
    rateWith: number,
    rateWithout: number,
    otherDays: number,
  ) => string;
  sleepLineNone: (sleepDays: number) => string;
  cycleLast: string;
  cycleInWindow: string;
  cycleAvgGap: string;
  cycleSetting: string;
  cycleVisits: string;
  dayShort: (n: number) => string;
  cycleNote: string;
  disclaimerHead: string;
  disclaimer1: string;
  disclaimer2: string;
};

const RT: Record<Lang, ReportStrings> = {
  en: {
    sampleName: 'Sample patient',
    sampleBanner: 'SAMPLE · Demo numbers. Not your records.',
    title: 'Doctor Visit Summary',
    subtitle: 'A summary of what you recorded yourself',
    period: 'Period',
    generated: 'Generated',
    sourceLabel: 'Source',
    sourceValue: 'MYON app · on-device log',
    periodLength: (days) => ` (${days} days)`,
    fieldName: 'Name',
    fieldStage: 'Self-reported stage',
    fieldDaysLogged: 'Days logged',
    fieldPeriodLog: 'Period log',
    notEntered: 'Not entered',
    none: 'None',
    daysLoggedValue: (logged, days) => `${logged} / ${days}`,
    kpiHot: 'Hot flashes',
    kpiSweat: 'Night sweats',
    kpiAvg: 'Avg intensity',
    kpiEntries: 'Symptom entries',
    kpiInDays: (days) => `in ${days} days`,
    kpiRated: (n) => `${n} rated`,
    kpiOnDays: (n) => `on ${n} days`,
    h2When: 'When hot flashes happened',
    h2Symptoms: 'Symptoms reported',
    h2Triggers: 'Triggers recorded',
    h2Meds: 'Medications',
    h2Cycle: 'Cycle',
    h2Notes: 'Recent notes',
    h2Questions: 'Questions for this visit',
    thSymptom: 'Symptom',
    thGroup: 'Group',
    thDays: 'Days',
    thTimes: 'Times',
    thAvg: 'Avg',
    thTrigger: 'Top trigger',
    thMedication: 'Medication',
    thReminder: 'Reminder',
    thTaken: 'Taken, last 7 days',
    emptySymptoms: 'No symptom entries in this period.',
    emptyMeds: 'No medications recorded.',
    emptyTriggers: 'No triggers recorded.',
    emptyNotes: 'No notes.',
    omitted: (n) => `${n} more symptom(s) omitted — the full log stays in the app.`,
    slotHint: (count, total, slot, range) =>
      `${count} of ${total} hot flash and night sweat entries were logged in the ${slot.toLowerCase()} (${range}).`,
    slotHintNone: 'No hot flash or night sweat timing recorded yet.',
    trendLine: (later, laterDays, earlier, earlierDays) =>
      `Average hot flash intensity: ${later}/5 in the latest ${laterDays} days, ${earlier}/5 in the ${earlierDays} days before.`,
    trendLineNone:
      'Intensity trend: rate hot flashes 1–5. With 2+ rated entries in each half of the period, the trend appears here.',
    sleepLine: (withHot, sleepDays, rateWith, rateWithout, otherDays) =>
      `${withHot} of ${sleepDays} poor-sleep days (${rateWith}%) also had a hot flash or night sweat, vs ${rateWithout}% of the other ${otherDays} logged days.`,
    sleepLineNone: (sleepDays) =>
      `${sleepDays} days with a sleep symptom logged. Record sleep symptoms and hot flashes on 3+ days each to compare.`,
    cycleLast: 'Last period start',
    cycleInWindow: 'Periods in period',
    cycleAvgGap: 'Average cycle (logged)',
    cycleSetting: 'App cycle setting',
    cycleVisits: 'Clinic visits logged',
    dayShort: (n) => `${n} d`,
    cycleNote: 'Cycle figures are logged intervals only — not for contraception or diagnosis.',
    disclaimerHead: 'Disclaimer',
    disclaimer1:
      'Personal log summary for medical consultation — not a medical diagnosis. It organises entries the person typed into the app; it is not a diagnosis, treatment plan, prevention advice or a contraceptive record. Please review symptoms and any treatment decisions with a clinician.',
    disclaimer2:
      'MYON keeps records on this device and never sends this sheet automatically. An exported file is stored and shared only by the person who exported it.',
  },
  ko: {
    sampleName: '예시 환자',
    sampleBanner: 'SAMPLE · 예시 데이터입니다. 실제 기록이 아닙니다.',
    title: '병원 상담용 요약',
    subtitle: '본인이 직접 기록한 내용을 정리한 자료입니다',
    period: '기간',
    generated: '작성일',
    sourceLabel: '기록 방식',
    sourceValue: 'MYON 앱 · 기기 내 기록',
    periodLength: (days) => ` (${days}일)`,
    fieldName: '이름',
    fieldStage: '자가 기재 단계',
    fieldDaysLogged: '기록한 날',
    fieldPeriodLog: '생리 기록',
    notEntered: '미입력',
    none: '없음',
    daysLoggedValue: (logged, days) => `${logged} / ${days}일`,
    kpiHot: '열감',
    kpiSweat: '야간 발한',
    kpiAvg: '평균 강도',
    kpiEntries: '증상 기록',
    kpiInDays: (days) => `${days}일 중`,
    kpiRated: (n) => `강도 기록 ${n}건`,
    kpiOnDays: (n) => `${n}일`,
    h2When: '열감이 나타난 시간대',
    h2Symptoms: '증상 빈도',
    h2Triggers: '함께 기록된 요인',
    h2Meds: '복약 기록',
    h2Cycle: '생리 기록',
    h2Notes: '최근 메모',
    h2Questions: '의사에게 물어볼 것',
    thSymptom: '증상',
    thGroup: '분류',
    thDays: '기록일',
    thTimes: '횟수',
    thAvg: '평균 강도',
    thTrigger: '자주 함께 기록된 요인',
    thMedication: '약 이름',
    thReminder: '알림 시간',
    thTaken: '최근 7일 복약률',
    emptySymptoms: '선택한 기간에 기록된 증상이 없습니다.',
    emptyMeds: '등록된 복약 기록이 없습니다.',
    emptyTriggers: '기록된 유발 요인이 없습니다.',
    emptyNotes: '메모가 없습니다.',
    omitted: (n) => `외 ${n}종은 생략했습니다. 전체 기록은 앱에서 볼 수 있습니다.`,
    slotHint: (count, total, slot, range) =>
      `열감·야간 발한 ${total}건 중 ${count}건이 ${slot} 시간대(${range})에 기록됐습니다.`,
    slotHintNone: '열감·야간 발한 시간대를 아직 기록하지 않았습니다.',
    trendLine: (later, laterDays, earlier, earlierDays) =>
      `열감 평균 강도: 최근 ${laterDays}일 ${later}/5, 그 전 ${earlierDays}일 ${earlier}/5.`,
    trendLineNone:
      '열감 강도 추이: 강도를 1~5로 남겨 주세요. 최근 기간과 그 전 기간에 각각 2건 이상 쌓이면 추이를 보여 드립니다.',
    sleepLine: (withHot, sleepDays, rateWith, rateWithout, otherDays) =>
      `수면 증상을 기록한 ${sleepDays}일 중 ${withHot}일(${rateWith}%)에 열감·야간 발한이 함께 기록됐고, 그렇지 않은 ${otherDays}일은 ${rateWithout}%였습니다.`,
    sleepLineNone: (sleepDays) =>
      `수면 증상 기록일 ${sleepDays}일 · 함께 기록된 비율을 보려면 수면 증상과 열감을 각각 3일 이상 기록해 주세요.`,
    cycleLast: '최근 생리 시작일',
    cycleInWindow: '기간 내 생리 기록',
    cycleAvgGap: '평균 주기(기록 기준)',
    cycleSetting: '앱 설정 주기',
    cycleVisits: '병원 기록',
    dayShort: (n) => `${n}일`,
    cycleNote: '주기는 기록 간격일 뿐이며 피임·진단에 쓰이지 않습니다.',
    disclaimerHead: '면책',
    disclaimer1:
      '이 문서는 본인이 앱에 입력한 기록을 정리한 것이며, 진단·치료·예방 또는 피임을 위한 의학적 판단이 아닙니다. 증상 해석과 치료 결정은 의료진과 상담하세요.',
    disclaimer2:
      'MYON은 기기 안에만 기록을 보관하며 이 문서를 자동으로 전송하지 않습니다. 내보낸 파일은 사용자가 직접 보관·전달합니다.',
  },
  ja: {
    sampleName: 'サンプル患者',
    sampleBanner: 'SAMPLE · 例示データです。実際の記録ではありません。',
    title: '受診用サマリー',
    subtitle: 'ご本人が記録した内容をまとめた資料です',
    period: '期間',
    generated: '作成日',
    sourceLabel: '記録方法',
    sourceValue: 'MYONアプリ · 端末内の記録',
    periodLength: (days) => `（${days}日）`,
    fieldName: '名前',
    fieldStage: '自己申告のステージ',
    fieldDaysLogged: '記録した日',
    fieldPeriodLog: '生理の記録',
    notEntered: '未入力',
    none: 'なし',
    daysLoggedValue: (logged, days) => `${logged} / ${days}日`,
    kpiHot: 'ほてり',
    kpiSweat: '寝汗',
    kpiAvg: '平均の強さ',
    kpiEntries: '症状の記録',
    kpiInDays: (days) => `${days}日間で`,
    kpiRated: (n) => `強さの記録 ${n}件`,
    kpiOnDays: (n) => `${n}日`,
    h2When: 'ほてりが起きた時間帯',
    h2Symptoms: '症状の頻度',
    h2Triggers: '一緒に記録されたきっかけ',
    h2Meds: '服薬の記録',
    h2Cycle: '生理の記録',
    h2Notes: '最近のメモ',
    h2Questions: '医師に聞きたいこと',
    thSymptom: '症状',
    thGroup: '分類',
    thDays: '記録日',
    thTimes: '回数',
    thAvg: '平均の強さ',
    thTrigger: 'よく一緒に出たきっかけ',
    thMedication: '薬の名前',
    thReminder: 'リマインダー',
    thTaken: '直近7日の服薬率',
    emptySymptoms: 'この期間に記録された症状はありません。',
    emptyMeds: '登録された服薬はありません。',
    emptyTriggers: '記録されたきっかけはありません。',
    emptyNotes: 'メモはありません。',
    omitted: (n) => `ほか${n}種類は省略しました。すべての記録はアプリで確認できます。`,
    slotHint: (count, total, slot, range) =>
      `ほてり・寝汗${total}件のうち${count}件が${slot}の時間帯（${range}）に記録されました。`,
    slotHintNone: 'ほてり・寝汗の時間帯はまだ記録されていません。',
    trendLine: (later, laterDays, earlier, earlierDays) =>
      `ほてりの平均の強さ：最近${laterDays}日は${later}/5、その前の${earlierDays}日は${earlier}/5。`,
    trendLineNone:
      'ほてりの強さの推移：強さを1〜5で記録してください。期間の前半・後半にそれぞれ2件以上たまると推移が表示されます。',
    sleepLine: (withHot, sleepDays, rateWith, rateWithout, otherDays) =>
      `睡眠の症状を記録した${sleepDays}日のうち${withHot}日（${rateWith}%）にほてり・寝汗も記録され、そうでない${otherDays}日は${rateWithout}%でした。`,
    sleepLineNone: (sleepDays) =>
      `睡眠の症状の記録日は${sleepDays}日です。睡眠の症状とほてりをそれぞれ3日以上記録すると比較できます。`,
    cycleLast: '直近の生理開始日',
    cycleInWindow: '期間内の生理記録',
    cycleAvgGap: '平均周期（記録から）',
    cycleSetting: 'アプリの周期設定',
    cycleVisits: '通院の記録',
    dayShort: (n) => `${n}日`,
    cycleNote: '周期は記録の間隔であり、避妊や診断には使えません。',
    disclaimerHead: '免責',
    disclaimer1:
      'この資料はご本人がアプリに入力した記録を整理したもので、診断・治療・予防、または避妊のための医学的判断ではありません。症状の解釈や治療の決定は医療者にご相談ください。',
    disclaimer2:
      'MYONは記録を端末内にのみ保管し、この資料を自動送信することはありません。書き出したファイルはご本人が保管・共有するものです。',
  },
  zh: {
    sampleName: '示例患者',
    sampleBanner: 'SAMPLE · 示例数据，不是你的记录。',
    title: '就诊摘要',
    subtitle: '这是你本人记录内容的整理',
    period: '期间',
    generated: '生成日期',
    sourceLabel: '记录来源',
    sourceValue: 'MYON 应用 · 设备内记录',
    periodLength: (days) => `（${days} 天）`,
    fieldName: '姓名',
    fieldStage: '自述阶段',
    fieldDaysLogged: '记录天数',
    fieldPeriodLog: '月经记录',
    notEntered: '未填写',
    none: '无',
    daysLoggedValue: (logged, days) => `${logged} / ${days} 天`,
    kpiHot: '潮热',
    kpiSweat: '盗汗',
    kpiAvg: '平均强度',
    kpiEntries: '症状记录',
    kpiInDays: (days) => `${days} 天内`,
    kpiRated: (n) => `强度记录 ${n} 条`,
    kpiOnDays: (n) => `${n} 天`,
    h2When: '潮热出现的时段',
    h2Symptoms: '症状频次',
    h2Triggers: '同时记录的诱因',
    h2Meds: '用药记录',
    h2Cycle: '月经记录',
    h2Notes: '最近的备注',
    h2Questions: '想问医生的问题',
    thSymptom: '症状',
    thGroup: '分类',
    thDays: '记录日',
    thTimes: '次数',
    thAvg: '平均强度',
    thTrigger: '最常同现的诱因',
    thMedication: '药品名称',
    thReminder: '提醒时间',
    thTaken: '最近 7 天依从率',
    emptySymptoms: '此期间没有症状记录。',
    emptyMeds: '没有登记用药。',
    emptyTriggers: '没有诱因记录。',
    emptyNotes: '没有备注。',
    omitted: (n) => `其余 ${n} 种已省略，完整记录可在应用中查看。`,
    slotHint: (count, total, slot, range) =>
      `${total} 条潮热和盗汗记录中，有 ${count} 条记录在${slot}（${range}）。`,
    slotHintNone: '还没有记录潮热和盗汗的时段。',
    trendLine: (later, laterDays, earlier, earlierDays) =>
      `潮热平均强度：最近 ${laterDays} 天为 ${later}/5，此前 ${earlierDays} 天为 ${earlier}/5。`,
    trendLineNone:
      '潮热强度趋势：请用 1–5 记录强度。当前后半段和前半段各有 2 条以上强度记录时，这里会显示趋势。',
    sleepLine: (withHot, sleepDays, rateWith, rateWithout, otherDays) =>
      `记录睡眠症状的 ${sleepDays} 天中有 ${withHot} 天（${rateWith}%）同时记录了潮热或盗汗，其余 ${otherDays} 天为 ${rateWithout}%。`,
    sleepLineNone: (sleepDays) =>
      `睡眠症状记录 ${sleepDays} 天。各记录 3 天以上的睡眠症状和潮热后即可比较。`,
    cycleLast: '最近一次月经开始日',
    cycleInWindow: '期间内的月经记录',
    cycleAvgGap: '平均周期（按记录）',
    cycleSetting: '应用周期设置',
    cycleVisits: '就诊记录',
    dayShort: (n) => `${n} 天`,
    cycleNote: '周期只是记录之间的间隔，不能用于避孕或诊断。',
    disclaimerHead: '免责声明',
    disclaimer1:
      '本文档整理的是本人在应用中输入的内容，不是诊断、治疗方案、预防建议，也不能作为避孕记录。症状的解读和治疗决定请咨询医生。',
    disclaimer2:
      'MYON 只在设备内保存记录，不会自动发送本文档。导出的文件由导出者自行保存和转交。',
  },
};

type SymptomRow = {
  id: string;
  count: number;
  days: number;
  avg: number | null;
  trigger: string | null;
};

function symptomRows(logs: SymptomLog[]): SymptomRow[] {
  const map = new Map<string, SymptomLog[]>();
  for (const log of logs) {
    const list = map.get(log.symptomId) ?? [];
    list.push(log);
    map.set(log.symptomId, list);
  }
  return [...map.entries()]
    .map(([id, list]) => {
      const rated = list.filter((l) => l.intensity > 0).map((l) => l.intensity);
      const triggerCounts = new Map<string, number>();
      for (const log of list) {
        for (const trigger of log.triggers) {
          if (trigger === 'unknown') continue;
          triggerCounts.set(trigger, (triggerCounts.get(trigger) ?? 0) + 1);
        }
      }
      const topTrigger = [...triggerCounts.entries()].sort((a, b) => b[1] - a[1])[0];
      return {
        id,
        count: list.length,
        days: new Set(list.map((l) => l.date)).size,
        avg: rated.length ? mean(rated) : null,
        trigger: topTrigger ? topTrigger[0] : null,
      };
    })
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}

function slotBars(logs: SymptomLog[]): { id: SlotId; count: number }[] {
  return TIME_SLOTS.map((slot) => ({
    id: slot.id,
    count: logs.filter(
      (l) => (l.symptomId === 'hot_flash' || l.symptomId === 'night_sweat') && slotOf(l.time) === slot.id,
    ).length,
  }));
}

function adherence(data: Data, med: Medicine, days = 7): number {
  const from = addDays(today(), -(days - 1));
  const taken = data.records.filter(
    (r) => r.kind === 'med-taken' && r.value === med.id && r.date >= from && r.date <= today(),
  ).length;
  return Math.round((taken / days) * 100);
}

function cycleSummary(records: RecordItem[], windowDays: number) {
  const from = addDays(today(), -(windowDays - 1));
  const periods = records
    .filter((r) => r.kind === 'period' && r.date >= from && r.date <= today())
    .sort((a, b) => a.date.localeCompare(b.date));
  const allPeriods = records
    .filter((r) => r.kind === 'period')
    .sort((a, b) => a.date.localeCompare(b.date));
  const gaps: number[] = [];
  for (let i = 1; i < allPeriods.length; i += 1) {
    const a = new Date(allPeriods[i - 1].date + 'T12:00:00').getTime();
    const b = new Date(allPeriods[i].date + 'T12:00:00').getTime();
    const diff = Math.round((b - a) / 86400000);
    if (diff > 0 && diff < 400) gaps.push(diff);
  }
  return {
    last: allPeriods.length ? allPeriods[allPeriods.length - 1].date : null,
    inWindow: periods.length,
    avgGap: gaps.length ? mean(gaps) : null,
    gaps: gaps.length,
  };
}

/**
 * The full sheet. `days` is 30 or 90; the summary is designed to stay inside two
 * A4 pages even at 90 days because only aggregates and the top rows are printed.
 */
export function buildDoctorReportHtml(
  data: Data,
  lang: Lang,
  days: number,
  options: ReportOptions = {},
): string {
  const s = RT[lang] ?? RT.en;
  const ins = computeInsights(data.symptomLogs, days);
  const rows = symptomRows(ins.logs);
  const bars = slotBars(ins.logs);
  const barMax = Math.max(1, ...bars.map((b) => b.count));
  const cycle = cycleSummary(data.records, days);
  const stage = MENO_STAGES.find((m) => m.id === data.settings.menoStage);
  const name = options.sample ? s.sampleName : data.settings.displayName.trim();
  const notes = sortByDateDesc(ins.logs.filter((l) => l.note.trim()))
    .slice(0, 5)
    .map(
      (l) =>
        `<li><b>${esc(formatDate(l.date, lang))}</b> · ${esc(symptomLabel(lang, l.symptomId))} — ${esc(l.note.trim())}</li>`,
    )
    .join('');
  const sleepLogs = ins.logs.filter((l) => SLEEP_SYMPTOMS.includes(l.symptomId));
  const sleepDays = new Set(sleepLogs.map((l) => l.date)).size;
  const appts = data.records
    .filter((r) => r.kind === 'hospital' && r.date >= addDays(today(), -days) && r.date <= today())
    .sort((a, b) => a.date.localeCompare(b.date));

  const kpi = (label: string, value: string, sub: string) => `
    <div class="kpi"><div class="kpiLabel">${esc(label)}</div><div class="kpiValue">${esc(value)}</div><div class="kpiSub">${esc(sub)}</div></div>`;

  const symptomTable = rows.length
    ? `<table>
        <thead><tr>
          <th style="width:30%">${esc(s.thSymptom)}</th>
          <th style="width:14%">${esc(s.thGroup)}</th>
          <th class="num" style="width:9%">${esc(s.thDays)}</th>
          <th class="num" style="width:8%">${esc(s.thTimes)}</th>
          <th class="num" style="width:14%">${esc(s.thAvg)}</th>
          <th style="width:25%">${esc(s.thTrigger)}</th>
        </tr></thead>
        <tbody>${rows
          .slice(0, 14)
          .map(
            (row) => `<tr>
              <td>${esc(symptomLabel(lang, row.id))}</td>
              <td class="muted">${esc(categoryLabel(lang, symptomById(row.id)?.cat ?? 'vasomotor'))}</td>
              <td class="num">${row.days}</td>
              <td class="num">${row.count}</td>
              <td class="num">${row.avg ? `${row.avg}/5` : '—'}</td>
              <td class="muted">${row.trigger ? esc(triggerLabel(lang, row.trigger)) : '—'}</td>
            </tr>`,
          )
          .join('')}</tbody>
      </table>`
    : `<div class="empty">${esc(s.emptySymptoms)}</div>`;

  const medicationTable = data.medicines.length
    ? `<table>
        <thead><tr>
          <th style="width:44%">${esc(s.thMedication)}</th>
          <th class="num">${esc(s.thReminder)}</th>
          <th class="num">${esc(s.thTaken)}</th>
        </tr></thead>
        <tbody>${data.medicines
          .map(
            (med) => `<tr>
              <td>${esc(med.name)}</td>
              <td class="num">${esc(med.time)}</td>
              <td class="num">${adherence(data, med)}%</td>
            </tr>`,
          )
          .join('')}</tbody>
      </table>`
    : `<div class="empty">${esc(s.emptyMeds)}</div>`;

  const topSlotRange = ins.topSlot
    ? TIME_SLOTS.find((slot) => slot.id === ins.topSlot!.id)?.range[lang]
    : undefined;

  const slotBlock = `<div class="slots">${bars
    .map(
      (bar) => `<div class="slot">
        <div class="slotBarWrap"><div class="slotBar" style="height:${Math.max(3, Math.round((bar.count / barMax) * 44))}px;${bar.count === 0 ? 'background:#DCE4DB' : ''}"></div></div>
        <div class="slotCount">${bar.count}</div>
        <div class="slotName">${esc(slotLabel(lang, bar.id))}</div>
      </div>`,
    )
    .join('')}</div>
    <div class="slotHint">${
      ins.topSlot
        ? esc(
            s.slotHint(
              ins.topSlot.count,
              ins.topSlot.total,
              slotLabel(lang, ins.topSlot.id),
              topSlotRange ?? '',
            ),
          )
        : esc(s.slotHintNone)
    }</div>`;

  const trendLine = ins.intensityTrend
    ? s.trendLine(
        String(ins.intensityTrend.later),
        Math.ceil(days / 2),
        String(ins.intensityTrend.earlier),
        Math.floor(days / 2),
      )
    : s.trendLineNone;

  const sleepLine = ins.sleepLink
    ? s.sleepLine(
        ins.sleepLink.sleepDaysWithHot,
        ins.sleepLink.sleepDays,
        ins.sleepLink.rateWith,
        ins.sleepLink.rateWithout,
        ins.sleepLink.otherDays,
      )
    : s.sleepLineNone(sleepDays);

  const triggerList = ins.topTriggers.length
    ? ins.topTriggers
        .map((t) => `<span class="pill">${esc(triggerLabel(lang, t.id))} <b>${t.count}</b></span>`)
        .join('')
    : `<span class="muted">${esc(s.emptyTriggers)}</span>`;

  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8" />
<title>MYON · ${esc(s.title)}</title>
<style>
  @page { size: A4; margin: 13mm 12mm 11mm; }
  * { box-sizing: border-box; }
  html, body { margin:0; padding:0; }
  body {
    font-family: -apple-system, "Apple SD Gothic Neo", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans KR", "Noto Sans CJK JP", "Noto Sans CJK SC", "Microsoft YaHei", "Malgun Gothic", Helvetica, Arial, sans-serif;
    color:#2B3A33; font-size:10.5px; line-height:1.5; background:#FFFFFF; padding: 2mm 0;
    width: 186mm; margin: 0 auto; -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .sampleBanner {
    background:#FBF1DE; color:#7A5A1F; border:1px solid #EBD8B0; border-radius:6px;
    padding:6px 10px; font-size:10px; font-weight:700; letter-spacing:.3px; margin-bottom:12px;
  }
  header { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:2px solid #527C6D; padding-bottom:9px; }
  header > div:first-child { min-width:0; flex:1; }
  .brand { font-size:9px; letter-spacing:2.4px; color:#718078; text-transform:uppercase; }
  h1 { font-size:19px; margin:3px 0 1px; color:#3F6154; letter-spacing:.2px; }
  .sub { font-size:9.5px; color:#718078; }
  .meta { text-align:right; font-size:9px; color:#718078; line-height:1.65; max-width:44%; flex:0 0 auto; word-break:keep-all; }
  .meta b { color:#3F6154; }
  .patient { display:flex; gap:8px; margin:10px 0 12px; }
  .field { flex:1 1 0; min-width:0; background:#F7F9F5; border:1px solid #E4EAE1; border-radius:7px; padding:6px 9px; }
  .field .k { font-size:8px; letter-spacing:.8px; text-transform:uppercase; color:#82908A; }
  .field .v { font-size:11px; font-weight:700; color:#2B3A33; margin-top:1px; word-break:keep-all; overflow-wrap:anywhere; }
  .kpis { display:flex; gap:7px; margin-bottom:13px; }
  .kpi { flex:1 1 0; min-width:0; border:1px solid #E4EAE1; border-radius:8px; padding:7px 8px; background:#FFFFFF; }
  .kpiLabel { font-size:8px; letter-spacing:.7px; text-transform:uppercase; color:#82908A; }
  .kpiValue { font-size:17px; font-weight:800; color:#3F6154; line-height:1.15; margin-top:1px; }
  .kpiSub { font-size:8px; color:#8A968F; }
  h2 { font-size:11px; letter-spacing:.4px; text-transform:uppercase; color:#3F6154; margin:15px 0 6px; padding-bottom:3px; border-bottom:1px solid #E7ECE4; }
  table { width:100%; border-collapse:collapse; font-size:9.5px; table-layout:fixed; }
  th { text-align:left; font-size:8px; letter-spacing:.6px; text-transform:uppercase; color:#82908A; font-weight:700; padding:5px 4px; border-bottom:1px solid #DCE5DA; }
  td { padding:5px 4px; border-bottom:1px solid #F0F3EE; vertical-align:top; word-break:keep-all; overflow-wrap:anywhere; }
  td:last-child, th:last-child { padding-left:10px; }
  td.num, th.num { text-align:right; font-variant-numeric: tabular-nums; }
  .muted { color:#7C8A83; }
  .empty { font-size:9.5px; color:#7C8A83; padding:8px 0; }
  .slots { display:flex; gap:8px; align-items:flex-end; margin:4px 0 4px; }
  .slot { flex:1; text-align:center; }
  .slotBarWrap { height:46px; display:flex; align-items:flex-end; justify-content:center; }
  .slotBar { width:26px; background:#7FA292; border-radius:3px 3px 0 0; }
  .slotCount { font-size:10px; font-weight:800; color:#3F6154; margin-top:3px; }
  .slotName { font-size:8.5px; color:#7C8A83; }
  .slotHint { font-size:9px; color:#6E7C75; margin-top:2px; }
  .line { font-size:9.5px; color:#4E5D56; margin:4px 0; }
  .ruled { margin-top:6px; }
  .ruled div { height:20px; border-bottom:1px solid #E4EAE1; }
  .pill { display:inline-block; background:#EDF3EC; color:#3F6154; border-radius:11px; padding:3px 8px; font-size:9px; margin:0 4px 4px 0; }
  ul.notes { margin:4px 0 0; padding-left:14px; font-size:9.5px; color:#4E5D56; }
  ul.notes li { margin-bottom:3px; }
  .two { display:flex; gap:14px; }
  .two > div { flex:1 1 0; min-width:0; }
  .pageBreak { page-break-before: always; }
  footer { margin-top:14px; border-top:1px solid #E4EAE1; padding-top:7px; font-size:8.5px; color:#7C8A83; line-height:1.6; }
  footer b { color:#5A6B63; }
</style></head><body>
  ${options.sample ? `<div class="sampleBanner">${esc(s.sampleBanner)}</div>` : ''}
  <header>
    <div>
      <div class="brand">MYON · Midlife Daily Care</div>
      <h1>${esc(s.title)}</h1>
      <div class="sub">${esc(s.subtitle)}</div>
    </div>
    <div class="meta">
      ${esc(s.period)}: <b>${esc(formatDate(ins.from, lang))} – ${esc(formatDate(ins.to, lang))}</b>${esc(s.periodLength(days))}<br/>
      ${esc(s.generated)}: ${esc(formatDate(today(), lang))}<br/>
      ${esc(s.sourceLabel)}: ${esc(s.sourceValue)}
    </div>
  </header>

  <div class="patient">
    <div class="field"><div class="k">${esc(s.fieldName)}</div><div class="v">${esc(name || s.notEntered)}</div></div>
    <div class="field"><div class="k">${esc(s.fieldStage)}</div><div class="v">${esc((stage ? stage.label[lang] : '') || s.notEntered)}</div></div>
    <div class="field"><div class="k">${esc(s.fieldDaysLogged)}</div><div class="v">${esc(s.daysLoggedValue(ins.loggedDays, days))}</div></div>
    <div class="field"><div class="k">${esc(s.fieldPeriodLog)}</div><div class="v">${cycle.last ? esc(formatDate(cycle.last, lang)) : esc(s.none)}</div></div>
  </div>

  <div class="kpis">
    ${kpi(s.kpiHot, String(ins.hotFlash), s.kpiInDays(days))}
    ${kpi(s.kpiSweat, String(ins.nightSweat), s.kpiInDays(days))}
    ${kpi(s.kpiAvg, ins.avgIntensity ? `${ins.avgIntensity}/5` : '—', s.kpiRated(ins.ratedCount))}
    ${kpi(s.kpiEntries, String(ins.totalCount), s.kpiOnDays(ins.loggedDays))}
  </div>

  <h2>${esc(s.h2When)}</h2>
  ${slotBlock}
  <div class="line">${esc(trendLine)}</div>

  <h2>${esc(s.h2Symptoms)}</h2>
  ${symptomTable}
  ${rows.length > 14 ? `<div class="line muted">${esc(s.omitted(rows.length - 14))}</div>` : ''}

  <h2>${esc(s.h2Triggers)}</h2>
  <div>${triggerList}</div>
  <div class="line">${esc(sleepLine)}</div>

  <div class="pageBreak"></div>

  <div class="two">
    <div>
      <h2>${esc(s.h2Meds)}</h2>
      ${medicationTable}
    </div>
    <div>
      <h2>${esc(s.h2Cycle)}</h2>
      <table>
        <tbody>
          <tr><td class="muted">${esc(s.cycleLast)}</td><td class="num">${cycle.last ? esc(formatDate(cycle.last, lang)) : '—'}</td></tr>
          <tr><td class="muted">${esc(s.cycleInWindow)}</td><td class="num">${cycle.inWindow}</td></tr>
          <tr><td class="muted">${esc(s.cycleAvgGap)}</td><td class="num">${cycle.avgGap ? esc(s.dayShort(cycle.avgGap)) : '—'}</td></tr>
          <tr><td class="muted">${esc(s.cycleSetting)}</td><td class="num">${esc(s.dayShort(data.settings.cycleDays))} · ${esc(s.dayShort(data.settings.periodDays))}</td></tr>
          <tr><td class="muted">${esc(s.cycleVisits)}</td><td class="num">${appts.length}</td></tr>
        </tbody>
      </table>
      <div class="line muted">${esc(s.cycleNote)}</div>
    </div>
  </div>

  <h2>${esc(s.h2Notes)}</h2>
  ${notes ? `<ul class="notes">${notes}</ul>` : `<div class="empty">${esc(s.emptyNotes)}</div>`}

  <h2>${esc(s.h2Questions)}</h2>
  <div class="ruled"><div></div><div></div><div></div></div>

  <footer>
    <b>${esc(s.disclaimerHead)}</b> · ${esc(s.disclaimer1)}<br/>
    ${esc(s.disclaimer2)}
  </footer>
</body></html>`;
}

/** True when there is enough data for a meaningful sheet. */
export function reportReadiness(data: Data, days: number): { ready: boolean; loggedDays: number } {
  const ins = computeInsights(data.symptomLogs, days);
  return { ready: ins.loggedDays >= 3, loggedDays: ins.loggedDays };
}

export type { Insights };

/**
 * Demo records for the free "sample report" preview: 30 days of plausible entries
 * with a fixed pattern (no randomness, so the preview never shifts between builds).
 */
export function buildSampleData(ref = today(), lang: Lang = 'en'): Data {
  const pattern: [number, string, number, string, string[]][] = [
    // [day offset from (ref-30), symptom, intensity, time, triggers]
    [1, 'hot_flash', 3, '22:40', ['caffeine']],
    [1, 'insomnia', 0, '23:30', ['stress']],
    [2, 'hot_flash', 4, '03:10', ['poor_sleep']],
    [2, 'night_sweat', 3, '03:20', ['poor_sleep']],
    [3, 'night_waking', 0, '02:50', []],
    [4, 'hot_flash', 2, '14:10', ['hot_weather']],
    [5, 'night_sweat', 3, '04:05', ['alcohol']],
    [5, 'mood_swing', 0, '10:20', ['poor_sleep']],
    [6, 'hot_flash', 3, '21:50', ['stress']],
    [7, 'fatigue', 0, '15:00', []],
    [8, 'hot_flash', 4, '02:30', ['poor_sleep']],
    [8, 'insomnia', 0, '01:10', ['stress']],
    [10, 'hot_flash', 3, '19:45', ['spicy_food']],
    [11, 'night_sweat', 2, '03:40', []],
    [12, 'headache', 0, '11:00', ['poor_sleep']],
    [13, 'hot_flash', 3, '23:15', ['caffeine']],
    [14, 'brain_fog', 0, '09:30', []],
    [15, 'hot_flash', 2, '16:20', ['hot_weather']],
    [15, 'irritability', 0, '18:00', ['stress']],
    [17, 'night_waking', 0, '03:00', []],
    [18, 'hot_flash', 3, '00:20', ['alcohol']],
    [19, 'night_sweat', 4, '02:10', ['poor_sleep']],
    [19, 'joint_pain', 0, '08:40', []],
    [21, 'hot_flash', 3, '20:30', ['stress']],
    [22, 'fatigue', 0, '14:30', []],
    [24, 'hot_flash', 2, '13:40', ['exercise']],
    [25, 'insomnia', 0, '23:50', ['caffeine']],
    [26, 'hot_flash', 3, '22:05', []],
    [27, 'night_sweat', 3, '03:05', ['poor_sleep']],
    [28, 'hot_flash', 2, '18:20', ['stress']],
    [29, 'mood_swing', 0, '11:30', []],
    [30, 'hot_flash', 1, '12:10', []],
  ];

  const sampleNotesByLang: Record<Lang, Record<number, string>> = {
    en: {
      2: 'Woke up soaked at 3am and changed the bedding.',
      7: 'Flush during a meeting, about five minutes long.',
      18: 'Rode it out with slow breathing, no change of clothes.',
    },
    ko: {
      2: '새벽 3시에 땀에 젖어 깨어 침구를 갈았어요.',
      7: '회의 중 열감, 5분 정도 지속.',
      18: '천천히 호흡하며 넘겼고 옷은 갈아입지 않았어요.',
    },
    ja: {
      2: '深夜3時に汗で目が覚めて寝具を替えました。',
      7: '会議中にほてり、5分ほど続きました。',
      18: 'ゆっくり呼吸してやり過ごし、着替えは不要でした。',
    },
    zh: {
      2: '凌晨 3 点汗湿醒来，换了床品。',
      7: '开会时潮热，持续约五分钟。',
      18: '慢慢呼吸度过了，没有换衣服。',
    },
  };
  const sampleNotes = sampleNotesByLang[lang] ?? sampleNotesByLang.en;

  const symptomLogs: SymptomLog[] = pattern.map(([offset, symptomId, intensity, time, triggers], i) => ({
    id: `sample-${i}`,
    date: addDays(ref, -(31 - offset)),
    symptomId,
    intensity,
    time,
    triggers,
    note: sampleNotes[i] ?? '',
    createdAt: `${addDays(ref, -(31 - offset))}T${time}:00.000Z`,
  }));

  const records: RecordItem[] = [
    {
      id: 'sample-period-1',
      kind: 'period',
      date: addDays(ref, -26),
      title: 'Period started',
      note: '',
      createdAt: `${addDays(ref, -26)}T08:00:00.000Z`,
    },
    {
      id: 'sample-period-2',
      kind: 'period',
      date: addDays(ref, -3),
      title: 'Period started',
      note: 'Lighter than usual',
      createdAt: `${addDays(ref, -3)}T08:00:00.000Z`,
    },
    {
      id: 'sample-hospital',
      kind: 'hospital',
      date: addDays(ref, -10),
      title: 'Gynecology follow-up',
      note: '',
      createdAt: `${addDays(ref, -1)}T09:00:00.000Z`,
    },
    ...[-6, -5, -4, -2, -1, 0].map((offset, i) => ({
      id: `sample-taken-a-${i}`,
      kind: 'med-taken' as const,
      date: addDays(ref, offset),
      title: 'Taken',
      note: '',
      value: 'sample-med-1',
      createdAt: `${addDays(ref, offset)}T08:05:00.000Z`,
    })),
    ...[-6, -4, -3, -1, 0].map((offset, i) => ({
      id: `sample-taken-b-${i}`,
      kind: 'med-taken' as const,
      date: addDays(ref, offset),
      title: 'Taken',
      note: '',
      value: 'sample-med-2',
      createdAt: `${addDays(ref, offset)}T13:05:00.000Z`,
    })),
  ];

  return {
    version: 3,
    safety: { checkIns: [], contacts: [], breathTimes: ['08:00', '13:00', '21:00'], breathNotificationIds: [] },
    dailyLooks: [],
    records,
    symptomLogs,
    medicines: [
      { id: 'sample-med-1', name: 'Estradiol gel 0.06%', time: '08:00', privateNotification: true },
      { id: 'sample-med-2', name: 'Vitamin D 1000 IU', time: '13:00', privateNotification: false },
    ],
    affiliateLinks: [],
    settings: {
      cycleDays: 28,
      periodDays: 5,
      goalWeight: '',
      locale: 'en',
      proPreview: false,
      proCache: null,
      displayName: '',
      menoStage: 'peri',
    },
  };
}

/** Every catalogue entry the report can name — used by the PDF self-check script. */
export const REPORT_SYMPTOM_COUNT = SYMPTOMS.length;

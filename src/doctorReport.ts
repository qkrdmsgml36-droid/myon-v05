// MYON v0.6 — Doctor Visit Summary.
//
// Builds a quiet, printable 1–2 page HTML sheet from what the person recorded on
// this device. Everything here is pure string work so the same builder can be
// rendered in the app (expo-print), previewed in a browser and checked by tests.
// No network, no server, no diagnosis: the sheet is a log summary with an explicit
// "not a medical diagnosis" footer.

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
  const ko = lang === 'ko';
  const ins = computeInsights(data.symptomLogs, days);
  const rows = symptomRows(ins.logs);
  const bars = slotBars(ins.logs);
  const barMax = Math.max(1, ...bars.map((b) => b.count));
  const cycle = cycleSummary(data.records, days);
  const stage = MENO_STAGES.find((s) => s.id === data.settings.menoStage);
  const name = options.sample ? (ko ? '예시 환자' : 'Sample patient') : data.settings.displayName.trim();
  const notes = sortByDateDesc(ins.logs.filter((l) => l.note.trim()))
    .slice(0, 5)
    .map((l) => `<li><b>${esc(formatDate(l.date, lang))}</b> · ${esc(symptomLabel(lang, l.symptomId))} — ${esc(l.note.trim())}</li>`)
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
          <th style="width:30%">${ko ? '증상' : 'Symptom'}</th>
          <th style="width:14%">${ko ? '분류' : 'Group'}</th>
          <th class="num" style="width:9%">${ko ? '기록일' : 'Days'}</th>
          <th class="num" style="width:8%">${ko ? '횟수' : 'Times'}</th>
          <th class="num" style="width:14%">${ko ? '평균 강도' : 'Avg'}</th>
          <th style="width:25%">${ko ? '자주 함께 기록된 요인' : 'Top trigger'}</th>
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
    : `<div class="empty">${ko ? '선택한 기간에 기록된 증상이 없습니다.' : 'No symptom entries in this period.'}</div>`;

  const medicationTable = data.medicines.length
    ? `<table>
        <thead><tr>
          <th style="width:44%">${ko ? '약 이름' : 'Medication'}</th>
          <th class="num">${ko ? '알림 시간' : 'Reminder'}</th>
          <th class="num">${ko ? '최근 7일 복약률' : 'Taken, last 7 days'}</th>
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
    : `<div class="empty">${ko ? '등록된 복약 기록이 없습니다.' : 'No medications recorded.'}</div>`;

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
        ? ko
          ? `열감·야간 발한 ${ins.topSlot.total}건 중 ${ins.topSlot.count}건이 ${slotLabel('ko', ins.topSlot.id)} 시간대(${TIME_SLOTS.find((s) => s.id === ins.topSlot!.id)?.range.ko})에 기록됐습니다.`
          : `${ins.topSlot.count} of ${ins.topSlot.total} hot flash and night sweat entries were logged in the ${slotLabel('en', ins.topSlot.id).toLowerCase()} (${TIME_SLOTS.find((s) => s.id === ins.topSlot!.id)?.range.en}).`
        : ko
          ? '열감·야간 발한 시간대를 아직 기록하지 않았습니다.'
          : 'No hot flash or night sweat timing recorded yet.'
    }</div>`;

  const trendLine = ins.intensityTrend
    ? ko
      ? `열감 평균 강도: 최근 ${Math.ceil(days / 2)}일 ${ins.intensityTrend.later}/5, 그 전 ${Math.floor(days / 2)}일 ${ins.intensityTrend.earlier}/5.`
      : `Average hot flash intensity: ${ins.intensityTrend.later}/5 in the latest ${Math.ceil(days / 2)} days, ${ins.intensityTrend.earlier}/5 in the ${Math.floor(days / 2)} days before.`
    : ko
      ? '열감 강도 추이: 강도를 1~5로 남겨 주세요. 최근 기간과 그 전 기간에 각각 2건 이상 쌓이면 추이를 보여 드립니다.'
      : 'Intensity trend: rate hot flashes 1–5. With 2+ rated entries in each half of the period, the trend appears here.';

  const sleepLine = ins.sleepLink
    ? ko
      ? `수면 증상을 기록한 ${ins.sleepLink.sleepDays}일 중 ${ins.sleepLink.sleepDaysWithHot}일(${ins.sleepLink.rateWith}%)에 열감·야간 발한이 함께 기록됐고, 그렇지 않은 날은 ${ins.sleepLink.rateWithout}%였습니다.`
      : `${ins.sleepLink.sleepDaysWithHot} of ${ins.sleepLink.sleepDays} poor-sleep days (${ins.sleepLink.rateWith}%) also had a hot flash or night sweat, vs ${ins.sleepLink.rateWithout}% of other logged days.`
    : ko
      ? `수면 증상 기록일 ${sleepDays}일 · 함께 기록된 비율을 보려면 수면 증상과 열감을 각각 3일 이상 기록해 주세요.`
      : `${sleepDays} days with a sleep symptom logged. Record sleep symptoms and hot flashes on 3+ days each to compare.`;

  const triggerList = ins.topTriggers.length
    ? ins.topTriggers
        .map(
          (t) =>
            `<span class="pill">${esc(triggerLabel(lang, t.id))} <b>${t.count}</b></span>`,
        )
        .join('')
    : `<span class="muted">${ko ? '기록된 유발 요인이 없습니다.' : 'No triggers recorded.'}</span>`;

  const title = ko ? '병원 상담용 요약' : 'Doctor Visit Summary';
  const subtitle = ko
    ? '본인이 직접 기록한 내용을 정리한 자료입니다'
    : 'A summary of what you recorded yourself';

  return `<!doctype html><html lang="${ko ? 'ko' : 'en'}"><head><meta charset="utf-8" />
<title>MYON · ${esc(title)}</title>
<style>
  @page { size: A4; margin: 13mm 12mm 11mm; }
  * { box-sizing: border-box; }
  html, body { margin:0; padding:0; }
  body {
    font-family: -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", Helvetica, Arial, sans-serif;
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
  ${options.sample ? `<div class="sampleBanner">SAMPLE · ${ko ? '예시 데이터입니다. 실제 기록이 아닙니다.' : 'Demo numbers. Not your records.'}</div>` : ''}
  <header>
    <div>
      <div class="brand">MYON · Midlife Daily Care</div>
      <h1>${esc(title)}</h1>
      <div class="sub">${esc(subtitle)}</div>
    </div>
    <div class="meta">
      ${ko ? '기간' : 'Period'}: <b>${esc(formatDate(ins.from, lang))} – ${esc(formatDate(ins.to, lang))}</b> (${days}${ko ? '일' : ' days'})<br/>
      ${ko ? '작성일' : 'Generated'}: ${esc(formatDate(today(), lang))}<br/>
      ${ko ? '기록 방식' : 'Source'}: ${ko ? 'MYON 앱 · 기기 내 기록' : 'MYON app · on-device log'}
    </div>
  </header>

  <div class="patient">
    <div class="field"><div class="k">${ko ? '이름' : 'Name'}</div><div class="v">${esc(name || (ko ? '미입력' : 'Not entered'))}</div></div>
    <div class="field"><div class="k">${ko ? '자가 기재 단계' : 'Self-reported stage'}</div><div class="v">${esc((stage ? stage.label[lang] : '') || (ko ? '미입력' : 'Not entered'))}</div></div>
    <div class="field"><div class="k">${ko ? '기록한 날' : 'Days logged'}</div><div class="v">${ins.loggedDays} / ${days}${ko ? '일' : ''}</div></div>
    <div class="field"><div class="k">${ko ? '생리 기록' : 'Period log'}</div><div class="v">${cycle.last ? esc(formatDate(cycle.last, lang)) : ko ? '없음' : 'None'}</div></div>
  </div>

  <div class="kpis">
    ${kpi(ko ? '열감' : 'Hot flashes', String(ins.hotFlash), ko ? `${days}일 중` : `in ${days} days`)}
    ${kpi(ko ? '야간 발한' : 'Night sweats', String(ins.nightSweat), ko ? `${days}일 중` : `in ${days} days`)}
    ${kpi(ko ? '평균 강도' : 'Avg intensity', ins.avgIntensity ? `${ins.avgIntensity}/5` : '—', ko ? `강도 기록 ${ins.ratedCount}건` : `${ins.ratedCount} rated`)}
    ${kpi(ko ? '증상 기록' : 'Symptom entries', String(ins.totalCount), ko ? `${ins.loggedDays}일` : `on ${ins.loggedDays} days`)}
  </div>

  <h2>${ko ? '열감이 나타난 시간대' : 'When hot flashes happened'}</h2>
  ${slotBlock}
  <div class="line">${esc(trendLine)}</div>

  <h2>${ko ? '증상 빈도' : 'Symptoms reported'}</h2>
  ${symptomTable}
  ${
    rows.length > 14
      ? `<div class="line muted">${ko ? `외 ${rows.length - 14}종은 생략했습니다. 전체 기록은 앱에서 볼 수 있습니다.` : `${rows.length - 14} more symptom(s) omitted — the full log stays in the app.`}</div>`
      : ''
  }

  <h2>${ko ? '함께 기록된 요인' : 'Triggers recorded'}</h2>
  <div>${triggerList}</div>
  <div class="line">${esc(sleepLine)}</div>

  <div class="pageBreak"></div>

  <div class="two">
    <div>
      <h2>${ko ? '복약 기록' : 'Medications'}</h2>
      ${medicationTable}
    </div>
    <div>
      <h2>${ko ? '생리 기록' : 'Cycle'}</h2>
      <table>
        <tbody>
          <tr><td class="muted">${ko ? '최근 생리 시작일' : 'Last period start'}</td><td class="num">${cycle.last ? esc(formatDate(cycle.last, lang)) : '—'}</td></tr>
          <tr><td class="muted">${ko ? '기간 내 생리 기록' : 'Periods in period'}</td><td class="num">${cycle.inWindow}</td></tr>
          <tr><td class="muted">${ko ? '평균 주기(기록 기준)' : 'Average cycle (logged)'}</td><td class="num">${cycle.avgGap ? `${cycle.avgGap}${ko ? '일' : ' d'}` : '—'}</td></tr>
          <tr><td class="muted">${ko ? '앱 설정 주기' : 'App cycle setting'}</td><td class="num">${data.settings.cycleDays}${ko ? '일' : ' d'} · ${data.settings.periodDays}${ko ? '일' : ' d'}</td></tr>
          <tr><td class="muted">${ko ? '병원 기록' : 'Clinic visits logged'}</td><td class="num">${appts.length}</td></tr>
        </tbody>
      </table>
      <div class="line muted">${ko ? '주기는 기록 간격일 뿐이며 피임·진단에 쓰이지 않습니다.' : 'Cycle figures are logged intervals only — not for contraception or diagnosis.'}</div>
    </div>
  </div>

  <h2>${ko ? '최근 메모' : 'Recent notes'}</h2>
  ${notes ? `<ul class="notes">${notes}</ul>` : `<div class="empty">${ko ? '메모가 없습니다.' : 'No notes.'}</div>`}

  <h2>${ko ? '의사에게 물어볼 것' : 'Questions for this visit'}</h2>
  <div class="ruled"><div></div><div></div><div></div></div>

  <footer>
    <b>${ko ? '면책' : 'Disclaimer'}</b> · Personal log summary for medical consultation — not a medical diagnosis.<br/>
    ${ko ? '이 문서는 본인이 앱에 입력한 기록을 정리한 것이며, 진단·치료·예방 또는 피임을 위한 의학적 판단이 아닙니다. 증상 해석과 치료 결정은 의료진과 상담하세요.' : 'This sheet organises entries the person typed into the app. It is not a diagnosis, treatment plan, prevention advice or a contraceptive record. Please review symptoms and any treatment decisions with a clinician.'}<br/>
    ${ko ? 'MYON은 기기 안에만 기록을 보관하며 이 문서를 자동으로 전송하지 않습니다. 내보낸 파일은 사용자가 직접 보관·전달합니다.' : 'MYON keeps records on this device and never sends this sheet automatically. An exported file is stored and shared only by the person who exported it.'}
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
export function buildSampleData(ref = today()): Data {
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

  const sampleNotes: Record<number, string> = {
    2: 'Woke up soaked at 3am and changed the bedding.',
    7: 'Flush during a meeting, about five minutes long.',
    18: 'Rode it out with slow breathing, no change of clothes.',
  };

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

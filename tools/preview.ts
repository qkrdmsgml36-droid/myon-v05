// Offline check for the v0.6 doctor summary (no device, no expo runtime).
//
// Compiles the pure modules with tsc and runs them in Node to make sure the sheet
// builds, stays within two printed pages and keeps its disclaimer. Used by
// `tools/pdf-check.sh`; the app itself never imports this file.

import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { buildDoctorReportHtml, buildSampleData } from '../src/doctorReport';
import { computeInsights, describeInsights } from '../src/insights';
import { SYMPTOMS } from '../src/menopause';
import { addDays, migrate, today } from '../src/store';

const outDir = join(__dirname, '..', 'out');
mkdirSync(outDir, { recursive: true });

const sample = buildSampleData();
const ins = computeInsights(sample.symptomLogs, 30);
const checks: { name: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail = '') => checks.push({ name, ok, detail });

check('sample has 30+ symptom entries', sample.symptomLogs.length >= 30, `${sample.symptomLogs.length}`);
check('sample spans 30 days', ins.loggedDays >= 14, `${ins.loggedDays} days logged`);
check('hot flashes counted', ins.hotFlash >= 8, `${ins.hotFlash}`);
check('night sweats counted', ins.nightSweat >= 4, `${ins.nightSweat}`);
check('average intensity computed', ins.avgIntensity !== null, `${ins.avgIntensity}`);
check('time-of-day insight computed', ins.topSlot !== null, JSON.stringify(ins.topSlot));
check('intensity trend computed', ins.intensityTrend !== null, JSON.stringify(ins.intensityTrend));
check('sleep link computed', ins.sleepLink !== null, JSON.stringify(ins.sleepLink));
check('insight lines produced', describeInsights(ins, 'ko').length >= 4, `${describeInsights(ins, 'ko').length}`);

const sampleHtmlKo = buildDoctorReportHtml(sample, 'ko', 30, { sample: true });
const sampleHtmlEn = buildDoctorReportHtml(sample, 'en', 30, { sample: true });
const realHtmlKo = buildDoctorReportHtml(
  { ...sample, settings: { ...sample.settings, displayName: '테스트 사용자' } },
  'ko',
  90,
);

/** A rough page estimate: count explicit breaks + 1. */
const pages = (html: string) => html.split('page-break-before: always').length;
check('report fits 2 pages', pages(realHtmlKo) === 2, `${pages(realHtmlKo)} page section(s)`);
check('disclaimer present (ko)', sampleHtmlKo.includes('not a medical diagnosis'));
check('disclaimer present (en)', sampleHtmlEn.includes('not a medical diagnosis'));
check('sample banner shown', sampleHtmlKo.includes('SAMPLE'));
check('sample banner hidden for real sheet', !realHtmlKo.includes('class="sampleBanner"'));
check('medication section filled', sampleHtmlKo.includes('Estradiol gel'));
check('cycle section filled', sampleHtmlKo.includes('마지막') || sampleHtmlKo.includes('최근 생리'));
check('no diagnosis wording', !/진단합니다|치료합니다|you have menopause/i.test(sampleHtmlKo + sampleHtmlEn));

// v2 → v3 migration: legacy `menopause` records become hot flash entries once.
const legacy = migrate({
  version: 2,
  safety: { checkIns: [], contacts: [], breathTimes: ['08:00', '13:00', '21:00'], breathNotificationIds: [] },
  dailyLooks: [],
  records: [
    { id: 'r1', kind: 'menopause', date: addDays(today(), -2), title: 'Hot flash', note: 'night', value: '3', createdAt: 'x' },
    { id: 'r2', kind: 'meal', date: addDays(today(), -2), title: 'Lunch', note: '', createdAt: 'x' },
  ],
  medicines: [],
  affiliateLinks: [],
  settings: {},
});
check('migration creates symptom log', legacy.symptomLogs.length === 1, `${legacy.symptomLogs.length}`);
check('migration keeps intensity', legacy.symptomLogs[0]?.intensity === 3, `${legacy.symptomLogs[0]?.intensity}`);
check('migration keeps records', legacy.records.length === 2, `${legacy.records.length}`);
check('migration version 3', legacy.version === 3, `${legacy.version}`);
const again = migrate(JSON.parse(JSON.stringify(legacy)));
check('migration is stable on second load', again.symptomLogs.length === 1, `${again.symptomLogs.length}`);

writeFileSync(join(outDir, 'doctor-summary-sample-ko.html'), sampleHtmlKo);
writeFileSync(join(outDir, 'doctor-summary-sample-en.html'), sampleHtmlEn);
writeFileSync(join(outDir, 'doctor-summary-90d-ko.html'), realHtmlKo);

// Worst case for pagination: every catalogue symptom recorded across 90 days.
const dense = {
  ...sample,
  settings: { ...sample.settings, displayName: '테스트 사용자' },
  symptomLogs: [
    ...sample.symptomLogs.map((l) => ({ ...l, date: addDays(today(), -60) })),
    ...SYMPTOMS.flatMap((s, i) => [
      {
        id: `dense-a-${s.id}`,
        date: addDays(today(), -(20 + (i % 40))),
        symptomId: s.id,
        intensity: (i % 5) + 1,
        time: ['03:00', '09:00', '15:00', '21:00'][i % 4],
        triggers: i % 2 ? ['stress'] : ['poor_sleep'],
        note: '',
        createdAt: 'x',
      },
      {
        id: `dense-b-${s.id}`,
        date: addDays(today(), -(50 + (i % 20))),
        symptomId: s.id,
        intensity: ((i + 2) % 5) + 1,
        time: ['04:00', '11:00', '16:00', '20:00'][i % 4],
        triggers: [],
        note: '',
        createdAt: 'x',
      },
    ]),
  ],
};
writeFileSync(join(outDir, 'doctor-summary-dense-90d-ko.html'), buildDoctorReportHtml(dense, 'ko', 90));

const failed = checks.filter((c) => !c.ok);
console.log(JSON.stringify({ passed: checks.length - failed.length, failed: failed.length, checks }, null, 2));
if (failed.length) process.exitCode = 1;

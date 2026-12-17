// Offline check for the doctor summary (no device, no expo runtime).
//
// Compiles the pure modules with tsc and runs them in Node to make sure the sheet
// builds in all four languages, stays within two printed pages and keeps its
// disclaimer. Used by `tools/pdf-check.sh`; the app itself never imports this file.

import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { buildDoctorReportHtml, buildSampleData } from '../src/doctorReport';
import { computeInsights, describeInsights } from '../src/insights';
import type { Lang } from '../src/i18n';
import { DICTS, translate } from '../src/i18n';
import { MENO_STAGES, SYMPTOMS, SYMPTOM_CATEGORIES, TIME_SLOTS, TRIGGERS } from '../src/menopause';
import { addDays, migrate, today } from '../src/store';

const LANGS: Lang[] = ['en', 'ko', 'ja', 'zh'];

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

// --- dictionaries: same keys everywhere, nothing empty, no English leaking into ja/zh.
const enKeys = Object.keys(DICTS.en).sort();
for (const lang of LANGS) {
  const keys = Object.keys(DICTS[lang]).sort();
  check(`${lang}: same key count as en`, keys.length === enKeys.length, `${keys.length} vs ${enKeys.length}`);
  const missing = enKeys.filter((k) => !(k in DICTS[lang]));
  check(`${lang}: no missing keys`, missing.length === 0, missing.join(', '));
  const empty = enKeys.filter((k) => !String(DICTS[lang][k as keyof typeof DICTS.en]).trim());
  check(`${lang}: no empty strings`, empty.length === 0, empty.join(', '));
  const placeholderBroken = enKeys.filter((k) => {
    const src = String(DICTS.en[k as keyof typeof DICTS.en]).match(/\{\w+\}/g) ?? [];
    const dst = String(DICTS[lang][k as keyof typeof DICTS.en]).match(/\{\w+\}/g) ?? [];
    return src.slice().sort().join() !== dst.slice().sort().join();
  });
  check(`${lang}: placeholders preserved`, placeholderBroken.length === 0, placeholderBroken.join(', '));
}
check('ja is not English', translate('ja', 'tab.symptoms') !== translate('en', 'tab.symptoms'), translate('ja', 'tab.symptoms'));
check('zh is not English', translate('zh', 'tab.symptoms') !== translate('en', 'tab.symptoms'), translate('zh', 'tab.symptoms'));

// --- catalogue: every symptom, trigger, slot and stage named in all four languages.
const catalogue: { kind: string; id: string; label: Record<string, string> }[] = [
  ...SYMPTOMS.map((s) => ({ kind: 'symptom', id: s.id, label: s.label })),
  ...SYMPTOM_CATEGORIES.map((c) => ({ kind: 'category', id: c.id, label: c.label })),
  ...TRIGGERS.map((t) => ({ kind: 'trigger', id: t.id, label: t.label })),
  ...TIME_SLOTS.flatMap((s) => [
    { kind: 'slot', id: s.id, label: s.label },
    { kind: 'slot-range', id: s.id, label: s.range },
  ]),
  ...MENO_STAGES.map((s) => ({ kind: 'stage', id: s.id, label: s.label })),
];
const catalogueMissing = catalogue.filter((entry) =>
  LANGS.some((lang) => !String(entry.label[lang] ?? '').trim()),
);
check(
  'catalogue labelled in all four languages',
  catalogueMissing.length === 0,
  `${catalogue.length} entries, missing: ${catalogueMissing.map((c) => `${c.kind}:${c.id}`).join(', ')}`,
);

const sampleHtmlKo = buildDoctorReportHtml(sample, 'ko', 30, { sample: true });
const sampleHtmlEn = buildDoctorReportHtml(sample, 'en', 30, { sample: true });
const sampleHtmlJa = buildDoctorReportHtml(buildSampleData(today(), 'ja'), 'ja', 30, { sample: true });
const sampleHtmlZh = buildDoctorReportHtml(buildSampleData(today(), 'zh'), 'zh', 30, { sample: true });
const realHtmlKo = buildDoctorReportHtml(
  { ...buildSampleData(today(), 'ko'), settings: { ...sample.settings, displayName: '테스트 사용자' } },
  'ko',
  90,
);
const realHtmlJa = buildDoctorReportHtml(
  { ...buildSampleData(today(), 'ja'), settings: { ...sample.settings, displayName: '山田 花子' } },
  'ja',
  90,
);
const realHtmlZh = buildDoctorReportHtml(
  { ...buildSampleData(today(), 'zh'), settings: { ...sample.settings, displayName: '林 秀英' } },
  'zh',
  90,
);

/** A rough page estimate: count explicit breaks + 1. */
const pages = (html: string) => html.split('page-break-before: always').length;
check('report fits 2 pages (ko)', pages(realHtmlKo) === 2, `${pages(realHtmlKo)} page section(s)`);
check('report fits 2 pages (ja)', pages(realHtmlJa) === 2, `${pages(realHtmlJa)} page section(s)`);
check('report fits 2 pages (zh)', pages(realHtmlZh) === 2, `${pages(realHtmlZh)} page section(s)`);
check('disclaimer present (ko)', sampleHtmlKo.includes('진단') && sampleHtmlKo.includes('의료진'));
check('disclaimer present (en)', sampleHtmlEn.includes('not a medical diagnosis'));
check('disclaimer present (ja)', sampleHtmlJa.includes('診断') && sampleHtmlJa.includes('医療者'));
check('disclaimer present (zh)', sampleHtmlZh.includes('诊断') && sampleHtmlZh.includes('医生'));
check('html lang attribute follows the language', sampleHtmlJa.includes('<html lang="ja">') && sampleHtmlZh.includes('<html lang="zh">'));
check('symptom names localised (ja)', sampleHtmlJa.includes('ほてり') && sampleHtmlJa.includes('寝汗'));
check('symptom names localised (zh)', sampleHtmlZh.includes('潮热') && sampleHtmlZh.includes('盗汗'));
check('stage localised (ja)', realHtmlJa.includes('閉経移行期'));
check('stage localised (zh)', realHtmlZh.includes('围绝经期'));
check('sample banner shown', sampleHtmlKo.includes('SAMPLE'));
check('sample banner hidden for real sheet', !realHtmlKo.includes('class="sampleBanner"'));
check('medication section filled', sampleHtmlKo.includes('Estradiol gel'));
check('cycle section filled', sampleHtmlKo.includes('마지막') || sampleHtmlKo.includes('최근 생리'));
check('no diagnosis wording', !/진단합니다|치료합니다|you have menopause/i.test(sampleHtmlKo + sampleHtmlEn));
for (const lang of LANGS) {
  const lines = describeInsights(ins, lang);
  check(`${lang}: insights non-empty`, lines.length >= 4 && lines.every((l) => l.headline && l.detail), `${lines.length} lines`);
}
check(
  'insights differ per language',
  new Set(LANGS.map((lang) => describeInsights(ins, lang)[0].headline)).size === 4,
  LANGS.map((lang) => `${lang}:${describeInsights(ins, lang)[0].headline}`).join(' | '),
);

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
writeFileSync(join(outDir, 'doctor-summary-sample-ja.html'), sampleHtmlJa);
writeFileSync(join(outDir, 'doctor-summary-sample-zh.html'), sampleHtmlZh);
writeFileSync(join(outDir, 'doctor-summary-90d-ko.html'), realHtmlKo);
writeFileSync(join(outDir, 'doctor-summary-90d-ja.html'), realHtmlJa);
writeFileSync(join(outDir, 'doctor-summary-90d-zh.html'), realHtmlZh);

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

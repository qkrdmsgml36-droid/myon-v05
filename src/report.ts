import * as Print from 'expo-print';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import type { Data, RecordItem } from './store';
import { sortByDateDesc, today, withinDays } from './store';
import type { Lang } from './i18n';
import { makeTranslator, translate } from './i18n';
import { formatDate } from './theme';
import { styleLabel, tagLabel } from './labels';
import { buildDoctorReportHtml, buildSampleData } from './doctorReport';

/**
 * PDF report (Pro) — the "take it to your doctor" artefact from design §4-3.
 * Free users see a preview card in the Log tab; Pro users can export this.
 */

const KIND_ORDER: RecordItem['kind'][] = [
  'period',
  'menopause',
  'hospital',
  'meal',
  'exercise',
  'weight',
  'habit',
  'mood',
  'breath',
  'med-taken',
];

function kindLabel(lang: Lang, kind: RecordItem['kind']): string {
  const t = makeTranslator(lang);
  if (kind === 'breath') return t('log.kind.breath');
  if (kind === 'med-taken') return t('log.kind.med');
  const map = {
    period: 'log.kind.period',
    menopause: 'log.kind.menopause',
    hospital: 'log.kind.hospital',
    meal: 'log.kind.meal',
    exercise: 'log.kind.exercise',
    weight: 'log.kind.weight',
    habit: 'log.kind.habit',
    mood: 'log.kind.mood',
  } as const;
  return t(map[kind as keyof typeof map] ?? 'log.kind.habit');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildReportHtml(data: Data, lang: Lang, days = 30): string {
  const t = makeTranslator(lang);
  const records = sortByDateDesc(data.records.filter((r) => withinDays(r.date, days)));
  const hot = records.filter((r) => r.kind === 'menopause').length;
  const from = records.length ? records[records.length - 1].date : today();
  const to = today();
  const name = data.settings.displayName.trim();

  const rows = records
    .slice(0, 120)
    .map(
      (r) => `<tr>
        <td>${escapeHtml(formatDate(r.date, lang))}</td>
        <td>${escapeHtml(kindLabel(lang, r.kind))}</td>
        <td>${escapeHtml(r.title)}${r.note ? `<div class="note">${escapeHtml(r.note)}</div>` : ''}</td>
        <td>${escapeHtml(r.value ?? '')}</td>
      </tr>`,
    )
    .join('');

  const byKind = KIND_ORDER.map((kind) => {
    const count = records.filter((r) => r.kind === kind).length;
    return count ? `<span class="stat">${escapeHtml(kindLabel(lang, kind))} <b>${count}</b></span>` : '';
  }).join('');

  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif; color:#293C35; padding:36px 34px; }
    h1 { font-size:22px; margin:0 0 4px; color:#527C6D; letter-spacing:.5px; }
    .brand { font-size:10px; letter-spacing:2px; color:#718078; text-transform:uppercase; }
    .sub { color:#718078; font-size:12px; margin:10px 0 4px; }
    .stats { margin:16px 0 6px; }
    .stat { display:inline-block; background:#EAF1E9; color:#3F6154; border-radius:20px; padding:5px 11px; font-size:11px; margin:0 6px 6px 0; }
    table { width:100%; border-collapse:collapse; margin-top:10px; font-size:11px; }
    th { text-align:left; color:#718078; font-weight:600; border-bottom:1px solid #E0E7DF; padding:7px 6px; font-size:10px; text-transform:uppercase; letter-spacing:.6px; }
    td { vertical-align:top; border-bottom:1px solid #EEF1EC; padding:8px 6px; }
    .note { color:#718078; font-size:10px; margin-top:2px; }
    .disclaimer { margin-top:20px; font-size:9.5px; color:#718078; line-height:1.6; border-top:1px solid #E0E7DF; padding-top:10px; }
    .empty { color:#718078; font-size:12px; padding:20px 0; }
  </style></head><body>
    <div class="brand">MYON · Midlife Daily Care</div>
    <h1>${escapeHtml(t('log.reportTitle'))}</h1>
    <div class="sub">${escapeHtml(t('log.reportSub', { from: formatDate(from, lang), to: formatDate(to, lang), count: records.length }))}</div>
    ${name ? `<div class="sub">${escapeHtml(t('log.reportFor', { name }))}</div>` : ''}
    <div class="stats">${byKind || `<span class="stat">${escapeHtml(t('log.reportStats', { count: 0, hot: 0 }))}</span>`}</div>
    ${
      rows
        ? `<table><thead><tr>
            <th>${escapeHtml(t('log.colDate'))}</th>
            <th>${escapeHtml(t('log.colType'))}</th>
            <th>${escapeHtml(t('log.colTitle'))}</th>
            <th>${escapeHtml(t('log.colValue'))}</th>
          </tr></thead><tbody>${rows}</tbody></table>`
        : `<div class="empty">${escapeHtml(t('log.empty'))}</div>`
    }
    <div class="disclaimer">${escapeHtml(t('log.reportDisclaimer'))}<br/>${escapeHtml(t('safety.privacy'))}</div>
  </body></html>`;
}

/**
 * Web build (github pages) — a browser has no PDF writer or share sheet, so the
 * same report opens in a new tab with a small print bar. Printing from Safari or
 * Chrome lets the reader save it as a PDF. Everything else stays the native path.
 */
function openReportOnWeb(html: string, fileName: string, lang: Lang): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const barLabel = translate(lang, 'report.printBar');
  const barButton = translate(lang, 'report.print');
  const bar = `<div class="myon-webbar">
    <span>${escapeHtml(barLabel)}</span>
    <button type="button" onclick="window.print()">${escapeHtml(barButton)}</button>
  </div>
  <style>
    .myon-webbar{position:sticky;top:0;z-index:9;display:flex;gap:10px;align-items:center;justify-content:space-between;
      padding:10px 14px;background:#527C6D;color:#fff;
      font:600 13px/1.4 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Hiragino Sans","Microsoft YaHei","Malgun Gothic",Roboto,sans-serif}
    .myon-webbar button{border:0;border-radius:10px;padding:8px 14px;background:#FAF9F5;color:#3F6154;
      font:700 13px/1.2 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Hiragino Sans","Microsoft YaHei","Malgun Gothic",Roboto,sans-serif;cursor:pointer}
    @media print{.myon-webbar{display:none}}
  </style>`;
  const doc = html.replace(/<body([^>]*)>/i, `<body$1>${bar}`);
  const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (win) {
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  }
  URL.revokeObjectURL(url);
  // Popup blocked: hand the file over as a download instead.
  try {
    const fileUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = fileUrl;
    link.download = fileName.replace(/\.pdf$/i, '.html');
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(fileUrl), 60000);
    return true;
  } catch {
    return false;
  }
}

async function sharePdf(html: string, fileName: string, lang: Lang): Promise<boolean> {
  if (Platform.OS === 'web') return openReportOnWeb(html, fileName, lang);
  try {
    const { uri } = await Print.printToFileAsync({ html });
    const folder = FileSystem.cacheDirectory;
    if (!folder) return false;
    const target = folder + fileName;
    await FileSystem.copyAsync({ from: uri, to: target }).catch(() => {});
    const shareUri = (await FileSystem.getInfoAsync(target)).exists ? target : uri;
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(shareUri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
    }
    return true;
  } catch {
    return false;
  }
}

export async function exportReport(data: Data, lang: Lang, days = 30): Promise<boolean> {
  return sharePdf(buildReportHtml(data, lang, days), `myon-report-${today()}.pdf`, lang);
}

/**
 * v0.6 doctor visit summary — the artefact this app exists to hand over.
 * `days` is 30 or 90 and the sheet stays at one or two A4 pages either way.
 */
export async function exportDoctorReport(data: Data, lang: Lang, days = 30): Promise<boolean> {
  return sharePdf(
    buildDoctorReportHtml(data, lang, days),
    `myon-doctor-summary-${days}d-${today()}.pdf`,
    lang,
  );
}

/** Free preview: a real PDF built from demo records, clearly marked SAMPLE. */
export async function exportSampleDoctorReport(lang: Lang, days = 30): Promise<boolean> {
  const sample = buildSampleData(today(), lang);
  return sharePdf(
    buildDoctorReportHtml(sample, lang, days, { sample: true }),
    `myon-doctor-summary-sample.pdf`,
    lang,
  );
}

/** Exposed for the offline preview renderer (`tools/doctor-preview.ts`). */
export { sharePdf as sharePdfHtml };

/** Lookbook PDF (Pro) — embeds photos as base64 so the file is self-contained. */
export async function exportLookbook(data: Data, lang: Lang): Promise<boolean> {
  const t = translate;
  const looks = data.dailyLooks
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 12);

  const blocks: string[] = [];
  for (const look of looks) {
    let src = '';
    if (look.photoUri.startsWith('data:')) {
      // Web build: photos picked in the browser are kept as data URIs.
      src = look.photoUri;
    } else {
      try {
        const info = await FileSystem.getInfoAsync(look.photoUri);
        if (info.exists) {
          const base64 = await FileSystem.readAsStringAsync(look.photoUri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          src = `data:image/jpeg;base64,${base64}`;
        }
      } catch {
        src = '';
      }
    }
    if (!src) continue;
    blocks.push(`<figure>
      <img src="${src}" />
      <figcaption>${escapeHtml(formatDate(look.date, lang))} · ${escapeHtml(styleLabel(lang, look.style))}${
        look.tags.length ? ' · ' + escapeHtml(look.tags.map((v) => tagLabel(lang, v)).join(', ')) : ''
      }${look.note ? `<div class="note">${escapeHtml(look.note)}</div>` : ''}</figcaption>
    </figure>`);
  }

  const from = looks.length ? looks[looks.length - 1].date : today();
  const to = looks.length ? looks[0].date : today();

  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, "Apple SD Gothic Neo", sans-serif; color:#293C35; padding:30px; }
    h1 { font-size:20px; color:#527C6D; margin:0 0 6px; }
    .sub { color:#718078; font-size:11px; margin-bottom:18px; }
    figure { margin:0 0 22px; page-break-inside:avoid; }
    img { width:100%; max-height:520px; object-fit:contain; border-radius:10px; background:#F7F6F2; }
    figcaption { font-size:11px; color:#718078; margin-top:6px; }
    .note { color:#293C35; margin-top:4px; }
  </style></head><body>
    <h1>${escapeHtml(t(lang, 'daily.lookbookTitle'))}</h1>
    <div class="sub">${escapeHtml(
      t(lang, 'daily.lookbookSub', { n: blocks.length, from: formatDate(from, lang), to: formatDate(to, lang) }),
    )}</div>
    ${blocks.join('') || `<div class="sub">${escapeHtml(t(lang, 'daily.empty'))}</div>`}
  </body></html>`;

  return sharePdf(html, `myon-lookbook-${today()}.pdf`, lang);
}

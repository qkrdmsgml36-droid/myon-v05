// MYON v0.7 — menopause symptom catalogue (English / Korean / Japanese / Chinese).
//
// Everything here is static, on-device data: no network call, no paid API and no
// medical logic. The catalogue only names what a person can record about her own
// day; the app never suggests a diagnosis or a treatment.
//
// Ids are stable English keys so a record written in one language reads correctly
// in the others, and so old backups keep working after a label changes.

import type { Lang } from './i18n';
import { translate } from './i18n';

export type SymptomCategory = 'vasomotor' | 'body' | 'sleep' | 'mood' | 'cycle';

export type Localized = { en: string; ko: string; ja: string; zh: string };

export type SymptomDef = {
  id: string;
  cat: SymptomCategory;
  label: Localized;
};

/** 30 symptoms across the five groups women most often track in midlife. */
export const SYMPTOMS: SymptomDef[] = [
  // Vasomotor — the core perimenopause signals
  {
    id: 'hot_flash',
    cat: 'vasomotor',
    label: { en: 'Hot flash', ko: '열감(홍조)', ja: 'ほてり（のぼせ）', zh: '潮热' },
  },
  {
    id: 'night_sweat',
    cat: 'vasomotor',
    label: { en: 'Night sweat', ko: '야간 발한(식은땀)', ja: '寝汗', zh: '盗汗' },
  },
  { id: 'chills', cat: 'vasomotor', label: { en: 'Chills', ko: '오한', ja: '寒気', zh: '发冷' } },
  {
    id: 'palpitations',
    cat: 'vasomotor',
    label: { en: 'Heart palpitations', ko: '두근거림', ja: '動悸', zh: '心悸' },
  },
  {
    id: 'dizziness',
    cat: 'vasomotor',
    label: { en: 'Dizziness', ko: '어지럼', ja: 'めまい', zh: '头晕' },
  },

  // Body & joints
  { id: 'headache', cat: 'body', label: { en: 'Headache', ko: '두통', ja: '頭痛', zh: '头痛' } },
  {
    id: 'joint_pain',
    cat: 'body',
    label: { en: 'Joint pain', ko: '관절 통증', ja: '関節痛', zh: '关节痛' },
  },
  {
    id: 'muscle_stiffness',
    cat: 'body',
    label: { en: 'Muscle stiffness', ko: '근육 뻣뻣함', ja: '筋肉のこわばり', zh: '肌肉僵硬' },
  },
  {
    id: 'breast_tenderness',
    cat: 'body',
    label: { en: 'Breast tenderness', ko: '유방 압통', ja: '乳房の張り', zh: '乳房胀痛' },
  },
  {
    id: 'bloating',
    cat: 'body',
    label: { en: 'Bloating', ko: '복부 팽만', ja: '腹部の張り', zh: '腹胀' },
  },
  {
    id: 'weight_change',
    cat: 'body',
    label: { en: 'Weight change', ko: '체중 변화', ja: '体重の変化', zh: '体重变化' },
  },
  {
    id: 'dry_skin',
    cat: 'body',
    label: {
      en: 'Dry or itchy skin',
      ko: '피부 건조·가려움',
      ja: '皮膚の乾燥・かゆみ',
      zh: '皮肤干燥·瘙痒',
    },
  },
  {
    id: 'hair_change',
    cat: 'body',
    label: { en: 'Hair thinning', ko: '모발 변화', ja: '髪の変化（抜け毛）', zh: '头发稀疏' },
  },
  {
    id: 'tingling',
    cat: 'body',
    label: {
      en: 'Tingling hands or feet',
      ko: '손발 저림',
      ja: '手足のしびれ',
      zh: '手脚发麻',
    },
  },

  // Sleep & energy
  {
    id: 'insomnia',
    cat: 'sleep',
    label: { en: 'Trouble falling asleep', ko: '잠들기 어려움', ja: '寝つきが悪い', zh: '入睡困难' },
  },
  {
    id: 'night_waking',
    cat: 'sleep',
    label: { en: 'Waking during the night', ko: '밤중에 깸', ja: '夜中に目が覚める', zh: '夜间醒来' },
  },
  {
    id: 'early_waking',
    cat: 'sleep',
    label: {
      en: 'Waking too early',
      ko: '새벽에 깨 잠이 안 옴',
      ja: '朝早く目が覚めて眠れない',
      zh: '早醒后再难入睡',
    },
  },
  {
    id: 'fatigue',
    cat: 'sleep',
    label: { en: 'Fatigue', ko: '피로·기력 저하', ja: '疲労感・気力低下', zh: '疲劳·精力下降' },
  },

  // Mood & mind
  {
    id: 'mood_swing',
    cat: 'mood',
    label: { en: 'Mood swings', ko: '기분 기복', ja: '気分の変動', zh: '情绪波动' },
  },
  {
    id: 'irritability',
    cat: 'mood',
    label: { en: 'Irritability', ko: '짜증·분노', ja: 'いらいら・怒りっぽさ', zh: '易怒' },
  },
  { id: 'anxiety', cat: 'mood', label: { en: 'Anxiety', ko: '불안', ja: '不安', zh: '焦虑' } },
  {
    id: 'low_mood',
    cat: 'mood',
    label: { en: 'Low mood', ko: '우울한 기분', ja: '気分の落ち込み', zh: '情绪低落' },
  },
  {
    id: 'brain_fog',
    cat: 'mood',
    label: {
      en: 'Brain fog',
      ko: '머리 안개·집중 어려움',
      ja: '頭がぼんやり・集中しにくい',
      zh: '脑雾·难以集中',
    },
  },
  {
    id: 'forgetfulness',
    cat: 'mood',
    label: { en: 'Forgetfulness', ko: '건망증', ja: 'もの忘れ', zh: '健忘' },
  },

  // Cycle & intimate
  {
    id: 'irregular_period',
    cat: 'cycle',
    label: { en: 'Irregular period', ko: '생리 불순', ja: '生理不順', zh: '月经不规律' },
  },
  {
    id: 'heavy_period',
    cat: 'cycle',
    label: { en: 'Heavy period', ko: '생리량 많음', ja: '経血量が多い', zh: '经量过多' },
  },
  {
    id: 'spotting',
    cat: 'cycle',
    label: {
      en: 'Spotting between periods',
      ko: '부정 출혈',
      ja: '不正出血',
      zh: '非经期点滴出血',
    },
  },
  {
    id: 'vaginal_dryness',
    cat: 'cycle',
    label: { en: 'Vaginal dryness', ko: '질 건조', ja: '膣の乾燥', zh: '阴道干涩' },
  },
  {
    id: 'urinary_urgency',
    cat: 'cycle',
    label: { en: 'Urinary urgency', ko: '빈뇨·요절박', ja: '頻尿・尿意切迫', zh: '尿频·尿急' },
  },
  {
    id: 'low_libido',
    cat: 'cycle',
    label: { en: 'Lower libido', ko: '성욕 저하', ja: '性欲の低下', zh: '性欲下降' },
  },
];

export const SYMPTOM_CATEGORIES: { id: SymptomCategory; icon: string; label: Localized }[] = [
  {
    id: 'vasomotor',
    icon: '🔥',
    label: { en: 'Hot flashes', ko: '열감·발한', ja: 'ほてり・発汗', zh: '潮热·出汗' },
  },
  { id: 'body', icon: '🦴', label: { en: 'Body', ko: '몸·관절', ja: 'からだ・関節', zh: '身体·关节' } },
  { id: 'sleep', icon: '🌙', label: { en: 'Sleep', ko: '수면·기력', ja: '睡眠・気力', zh: '睡眠·精力' } },
  { id: 'mood', icon: '💭', label: { en: 'Mood', ko: '기분·정신', ja: '気分・こころ', zh: '情绪·心理' } },
  { id: 'cycle', icon: '🌸', label: { en: 'Cycle', ko: '생리·비뇨', ja: '生理・泌尿', zh: '月经·泌尿' } },
];

export const TRIGGERS: { id: string; label: Localized }[] = [
  { id: 'caffeine', label: { en: 'Caffeine', ko: '카페인', ja: 'カフェイン', zh: '咖啡因' } },
  { id: 'alcohol', label: { en: 'Alcohol', ko: '음주', ja: '飲酒', zh: '饮酒' } },
  { id: 'spicy_food', label: { en: 'Spicy food', ko: '매운 음식', ja: '辛い食べ物', zh: '辛辣食物' } },
  { id: 'stress', label: { en: 'Stress', ko: '스트레스', ja: 'ストレス', zh: '压力' } },
  { id: 'poor_sleep', label: { en: 'Poor sleep', ko: '수면 부족', ja: '睡眠不足', zh: '睡眠不足' } },
  { id: 'hot_weather', label: { en: 'Hot weather', ko: '더위', ja: '暑さ', zh: '高温天气' } },
  { id: 'exercise', label: { en: 'Exercise', ko: '운동', ja: '運動', zh: '运动' } },
  { id: 'heavy_meal', label: { en: 'Heavy meal', ko: '과식', ja: '食べ過ぎ', zh: '暴饮暴食' } },
  { id: 'smoking', label: { en: 'Smoking', ko: '흡연', ja: '喫煙', zh: '吸烟' } },
  {
    id: 'medicine_change',
    label: { en: 'Medication change', ko: '복약 변경', ja: '薬の変更', zh: '用药变化' },
  },
  { id: 'period', label: { en: 'Near period', ko: '생리 전후', ja: '生理前後', zh: '经期前后' } },
  {
    id: 'unknown',
    label: { en: 'No clear trigger', ko: '특별한 요인 없음', ja: '思い当たらない', zh: '无明显诱因' },
  },
];

export type SlotId = 'night' | 'morning' | 'afternoon' | 'evening';

/** Night 22:00–04:59, morning 05:00–11:59, afternoon 12:00–17:59, evening 18:00–21:59. */
export const TIME_SLOTS: { id: SlotId; label: Localized; range: Localized }[] = [
  {
    id: 'night',
    label: { en: 'Night', ko: '밤', ja: '夜', zh: '夜间' },
    range: { en: '10pm–5am', ko: '22–05시', ja: '22–5時', zh: '22–5点' },
  },
  {
    id: 'morning',
    label: { en: 'Morning', ko: '아침', ja: '朝', zh: '早晨' },
    range: { en: '5am–12pm', ko: '05–12시', ja: '5–12時', zh: '5–12点' },
  },
  {
    id: 'afternoon',
    label: { en: 'Afternoon', ko: '오후', ja: '午後', zh: '下午' },
    range: { en: '12pm–6pm', ko: '12–18시', ja: '12–18時', zh: '12–18点' },
  },
  {
    id: 'evening',
    label: { en: 'Evening', ko: '저녁', ja: '夜（夕方）', zh: '傍晚' },
    range: { en: '6pm–10pm', ko: '18–22시', ja: '18–22時', zh: '18–22点' },
  },
];

/** Symptoms that count as a sleep problem when pairing sleep with hot flashes. */
export const SLEEP_SYMPTOMS = ['insomnia', 'night_waking', 'early_waking'];

/** The two vasomotor symptoms the doctor summary highlights separately. */
export const VASOMOTOR_IDS = ['hot_flash', 'night_sweat'];

export type MenoStage = 'peri' | 'meno' | 'post' | 'unsure' | '';

export const MENO_STAGES: { id: Exclude<MenoStage, ''>; label: Localized }[] = [
  {
    id: 'peri',
    label: {
      en: 'Perimenopause',
      ko: '폐경 이행기(전폐경)',
      ja: '閉経移行期（更年期）',
      zh: '围绝经期',
    },
  },
  { id: 'meno', label: { en: 'Menopause', ko: '폐경기', ja: '閉経期', zh: '绝经期' } },
  { id: 'post', label: { en: 'Postmenopause', ko: '폐경 후', ja: '閉経後', zh: '绝经后期' } },
  {
    id: 'unsure',
    label: { en: 'Not sure', ko: '잘 모르겠음', ja: 'わからない', zh: '不确定' },
  },
];

export function symptomById(id: string): SymptomDef | undefined {
  return SYMPTOMS.find((s) => s.id === id);
}

export function symptomLabel(lang: Lang, id: string): string {
  const found = symptomById(id);
  return found ? found.label[lang] : id;
}

export function categoryLabel(lang: Lang, cat: SymptomCategory): string {
  const found = SYMPTOM_CATEGORIES.find((c) => c.id === cat);
  return found ? found.label[lang] : cat;
}

export function triggerLabel(lang: Lang, id: string): string {
  const found = TRIGGERS.find((t) => t.id === id);
  return found ? found.label[lang] : id;
}

export function slotLabel(lang: Lang, id: SlotId): string {
  const found = TIME_SLOTS.find((s) => s.id === id);
  return found ? found.label[lang] : id;
}

export function slotRangeLabel(lang: Lang, id: SlotId): string {
  const found = TIME_SLOTS.find((s) => s.id === id);
  return found ? found.range[lang] : id;
}

export function stageLabel(lang: Lang, stage: MenoStage): string {
  if (!stage) return '';
  const found = MENO_STAGES.find((s) => s.id === stage);
  return found ? found.label[lang] : '';
}

/** 'HH:MM' → slot id. Anything unparseable lands in the morning bucket. */
export function slotOf(time: string): SlotId {
  const hour = Number.parseInt((time || '').slice(0, 2), 10);
  if (Number.isNaN(hour)) return 'morning';
  if (hour >= 22 || hour < 5) return 'night';
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
}

export function nowTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** Intensity 1–5; 0 means "logged, but not rated". */
export function intensityLabel(lang: Lang, value: number): string {
  if (!value) return translate(lang, 'symptom.intensityNotSet');
  return `${value}/5`;
}

// 코인 표시 어댑터(Rules v2 · C1): v1(`faces.H/T/E {text,trip…}`·`cost`)과 v2(`faces.H/T {heat,text}`·`jackpot`·`type`) 코인 뷰를
// 한 곳에서 흡수한다. 코인 카드·툴팁·손패 요약이 이 모듈의 순수 함수만 읽는다(DOM 없음 → 단위 테스트).
import { PAL } from '../text.js';
import { findGrants, STATUS_NAMES } from '../keywords/status_explain.js';
import { faceOddsPct } from '../../shared/toss.js';
import { headsChance as headsV2, jackpotChance as jackpotV2 } from '../../shared/v2/toss.js';

export const FLAME = '🔥';

/** v2 코인 뷰인가: 면에 `heat` 가 있거나 `jackpot`·`type` 이 있다. */
export function isV2View(view) {
  if (!view || !view.faces) return false;
  const h = view.faces.H;
  return !!(h && typeof h.heat === 'number') || view.jackpot !== undefined;
}

// ───────── 유형(안전형·도박형·준비형) ─────────
export const TYPE_LABEL = Object.freeze({ safe: '안전형', gamble: '도박형', prep: '준비형' });
/** 유형 링 색(trip32 인덱스): 안전 시안 · 도박 마젠타 · 준비 노랑(REDESIGN §4.7). */
export const TYPE_RING = Object.freeze({ safe: 13, gamble: 9, prep: 27 });
export const TYPE_HINT = Object.freeze({ safe: '열기가 오르지 않아요', gamble: '열기가 크게 올라요', prep: '판을 준비하는 코인이에요' });

export function coinTypeOf(view) {
  if (!view) return null;
  if (view.type === 'safe' || view.type === 'gamble' || view.type === 'prep') return view.type;
  if (!isV2View(view)) return null;
  const hs = ['H', 'T'].map((f) => (view.faces[f] ? view.faces[f].heat || 0 : 0));
  if (hs.every((h) => h === 0)) return 'safe';
  return hs.some((h) => h >= 2) ? 'gamble' : 'prep';
}
export const typeLabel = (view) => TYPE_LABEL[coinTypeOf(view)] || '';
export const typeRingColor = (view) => { const t = coinTypeOf(view); return t ? PAL[TYPE_RING[t]] : null; };

// ───────── 면 문구 ─────────
const HEAT_PREFIX = /^🔥\d+\s*/;

/** 면 문구에서 열기 접두("🔥2 ")를 뗀 효과 문구. */
export const effectText = (text) => String(text || '').replace(HEAT_PREFIX, '');

/** 효과 문구의 첫 절("피해 6 · 적 약화 1" → "피해 6"). */
export const firstClause = (text) => effectText(text).split(' · ')[0] || '';

// 손 요약용 줄임말(수치가 붙으면 폭이 38px 안에 들어와야 한다)
const SHORT = { 징크스: '징크', 식히기: '식힘', 뒤집기: '뒤집', 축복: '축복', 불씨: '불씨' };
const num = (s) => { const m = /(\d+)(?:×(\d+))?/.exec(s); return m ? (m[2] ? `${m[1]}×${m[2]}` : m[1]) : null; };

/** 효과 종류(색): damage 주황 · block 시안 · heal 연두 · 그 밖 흰색. 한 절을 넘기면 그 절의 종류. */
export function effectKind(text) {
  const t = effectText(text);
  if (/피해|공격/.test(t)) return 'damage';
  if (/방어/.test(t)) return 'block';
  if (/회복|체력/.test(t)) return 'heal';
  return 'other';
}

/** 손 요약이 보여 줄 대표 절: "연속 2 이상: 피해 10 / 피해 5" → "피해 10", "축복 1 · 방어 6" → "방어 6"(피해·방어·회복이 있으면 그 절), 없으면 첫 절. */
export function mainClause(text) {
  let t = effectText(text);
  const ci = t.indexOf(':');
  if (ci >= 0) t = t.slice(ci + 1).trim(); // 조건("TT:")·패턴 접두
  t = t.split(' / ')[0];
  const clauses = t.split(' · ');
  return clauses.find((c) => /피해|방어|회복/.test(c)) || clauses[0] || '';
}

/** 손패 요약 한 줄(앞 또는 뒤): { heat, kind, value(수치 또는 짧은 단어), text }. */
export function faceSummary(view, face) {
  const f = view && view.faces && view.faces[face];
  if (!f) return { heat: 0, kind: 'other', value: '', text: '' };
  const clause = mainClause(f.text);
  const kind = effectKind(clause);
  let value = num(clause);
  if (kind === 'other') { // 피해·방어·회복이 아닌 효과는 짧은 동사 + 수치: "뽑기1" · "뒤집" · "징크1" · "용해3"
    const words = clause.replace(/^(모든 적|적|직전 코인|자신|코인 하나|손에서 코인)\s+/, '').split(/\s+/).filter(Boolean);
    const raw = value === null ? words[words.length - 1] || '' : words.find((w) => !/\d/.test(w)) || '';
    const verb = SHORT[raw] || [...raw].slice(0, 3).join('');
    value = value === null ? verb : `${verb}${value}`;
  } else if (value === null) value = [...clause.replace(/\s+/g, '')].slice(0, 3).join('');
  return { heat: typeof f.heat === 'number' ? f.heat : 0, kind, value, text: effectText(f.text) };
}

/** 손패 코인 아래 두 줄: [{ face:'H', heat, kind, value }, { face:'T', … }] — 화면은 "🔥2 6" 형식으로 그린다. */
export const handLines = (view) => ['H', 'T'].map((face) => ({ face, ...faceSummary(view, face) }));

/** 한 줄 문자열(툴팁·테스트용): "🔥2 6". 🔥0 은 아이콘을 생략. */
export const summaryString = (s) => `${s.heat > 0 ? `${FLAME}${s.heat} ` : ''}${s.value}`;

// ───────── 툴팁 모델(coins.coinTipModel 의 v2 분기) ─────────
const RARITY_LABEL = { basic: '기본', common: '일반', uncommon: '고급', rare: '희귀', curse: '저주' };
const wrapLen = (s, max) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/**
 * v2 툴팁 행(순수). 반환 { subFlags, oddsPct, jackpotText, faces:[{face,heat,text,up,from}] }.
 * 화면 배치는 coins.js 가 한다(행 종류 title·sub·odds·face·tags).
 */
export function tipParts(view, { odds = null } = {}) {
  const flags = [];
  const tl = typeLabel(view);
  if (tl) flags.push(tl);
  flags.push(RARITY_LABEL[view.rarity] || view.rarity);
  if (view.merged) flags.push('합성');
  if (view.swapped) flags.push('면 교환');
  if (view.vanish) flags.push('일회용');
  const pH = odds ? odds.pH : view.heads;
  const pJ = odds ? (odds.pJ ?? odds.pE ?? view.jackpot) : view.jackpot ?? 2;
  return { subFlags: flags.join(' · '), pH, pJ, hint: TYPE_HINT[coinTypeOf(view)] || '' };
}

/** 면 한 칸의 툴팁 문구(길면 자른다 — 24자 한도는 데이터가 지키지만 안전장치). */
export const faceTipText = (view, face) => wrapLen(view.faces[face] ? readRepeat(view.faces[face].text) || '효과 없음' : '효과 없음', 40);

// ───────── 압축 표기 풀어쓰기(FX26) ─────────
export const FACE_NAME = Object.freeze({ H: '앞면(해)', T: '뒷면(달)' });
const HEAT_LEAD = /^🔥(\d+)\s*/;
const REPEAT = /(피해|방어|회복) (\d+)×(\d+)/g;

/** 화면용 면 문구: "피해 4×3" 의 곱이 (양)×(횟수)임을 "4×3회" 로 드러낸다(손패 요약은 폭이 좁아 그대로 둔다). */
export const readRepeat = (text) => String(text || '').replace(REPEAT, '$1 $2×$3회');

/** 면 문구 하나를 풀어쓴다: "🔥2 피해 4×3" → "앞면(해): 열기 +2, 피해 4씩 3번". 면이 없으면 null. */
export function unfoldFace(view, face) {
  const f = view && view.faces && view.faces[face];
  if (!f) return null;
  const raw = String(f.text || '');
  const m = HEAT_LEAD.exec(raw);
  const body = effectText(raw).replace(REPEAT, '$1 $2씩 $3번').split(' · ').join(', ');
  return `${FACE_NAME[face]}: ${m ? `열기 +${m[1]}, ` : ''}${body || '효과 없음'}`;
}

/** 풀어쓰기가 필요한 코인인가(불꽃 접두 또는 N×M 이 있음). 필요 없으면 [] — 툴팁은 줄을 더하지 않는다. */
export function unfoldLines(view) {
  if (!isV2View(view)) return [];
  const need = ['H', 'T'].some((k) => { const t = view.faces[k] && view.faces[k].text; return t && (HEAT_LEAD.test(t) || /(피해|방어|회복) \d+×\d+/.test(t)); });
  return [...(need ? ['H', 'T'].map((k) => unfoldFace(view, k)).filter(Boolean) : []), ...statusGrantLines(view)];
}

/** FX31: 면 효과 속 상태 부여("축복 2"·"적 약화 1")를 겹당 수치·줄어드는 시점까지 풀어쓴 줄. 두 면에 같은 부여면 한 번만, 다르면 "앞면 효과 ·"/"뒷면 효과 ·" 를 붙인다. 없으면 []. */
export function statusGrantLines(view) {
  if (!isV2View(view)) return [];
  const byKey = new Map();
  for (const k of ['H', 'T']) {
    for (const g of findGrants(faceTipText(view, k))) {
      const id = `${g.key}|${g.n}|${g.who}`;
      if (!byKey.has(id)) byKey.set(id, { g, faces: [] });
      byKey.get(id).faces.push(k);
    }
  }
  const both = [...byKey.values()].every((x) => x.faces.length === 2);
  return [...byKey.values()].map(({ g, faces }) => `${both || faces.length === 2 ? '' : `${faces[0] === 'H' ? '앞면' : '뒷면'} 효과 · `}${STATUS_NAMES[g.key]} ${g.n} = ${g.text}`);
}

/** 코인 상세 "기호 해설" 한 줄씩(구조 설명만). */
export const SYMBOL_GUIDE = Object.freeze([
  { mark: 'face', text: '해 = 앞면, 달 = 뒷면' },
  { mark: 'heat', text: '불꽃 숫자 = 던지면 오르는 열기' },
  { mark: 'num', text: '그냥 숫자 = 피해·방어·회복의 양' },
  { mark: 'rep', text: '4×3 = 4씩 3번 (양 × 횟수)' },
  { mark: 'jackpot', text: '잭팟 = 두 면 효과가 모두 나와요' },
]);

export const JACKPOT_TIP = '잭팟: 앞·뒤 효과가 둘 다 나와요 (열기 없음)';

// ───────── 코인 한 줄 정보·확률·정렬 키(v1/v2 한 곳 — 보상·상점·주머니·상세 화면이 같이 쓴다) ─────────
/**
 * "희귀도 · 모조 n · 앞면 55% · #태그"(v1) / "희귀도 · 도박형 · 앞면 55% · #태그"(v2). rarity = 한글 희귀도, odds 면 앞면 확률 포함.
 * v2 의 앞면 확률은 코인 기본값(heads), 잭팟은 따로 표시하지 않는다.
 */
export function coinSubline(view, { rarity, odds = false, tags = '' } = {}) {
  const parts = [rarity];
  if (isV2View(view)) {
    const t = typeLabel(view);
    if (t) parts.push(t);
    if (odds) parts.push(`앞면 ${faceOddsPct(view.heads, view.jackpot ?? 2).H}%`);
  } else {
    parts.push(`모조 ${view.cost}`);
    if (odds) parts.push(`앞면 ${faceOddsPct(view.heads, view.edge ?? 2).H}%`);
  }
  if (tags) parts.push(tags);
  return parts.join(' · ');
}

/** 코인 상세의 확률 {H,T,E(=잭팟)}: v2 는 축복·징크스 없이 기본값 + 런 수정자(headsBonus·jackpotBonus). odds = 전투 중 현재값 { pH, pJ|pE }. */
export function coinOddsFor(view, merged, { odds = null, mod = {}, K = {} } = {}) {
  const pH = odds ? odds.pH : headsV2({ heads: view.heads, merged }, { headsBonus: mod.headsBonus || 0 }, K.HEAT_MAX ? K : undefined);
  const pJ = odds ? (odds.pJ ?? odds.pE) : jackpotV2({ jackpot: view.jackpot ?? 2, merged }, { jackpotBonus: mod.jackpotBonus || 0 }, K.HEAT_MAX ? K : undefined);
  return { ...faceOddsPct(pH, pJ), live: !!odds };
}

/** 정렬 키 「모조」: v1 은 cost, v2 는 두 면 열기 합(「열기」 정렬). */
export const costKey = (view) => (isV2View(view) ? (view.faces.H.heat || 0) + (view.faces.T.heat || 0) : view.cost);

// 코인 정보 모델(FX30, 순수): 코인이 나오는 모든 화면이 같은 내용을 보여 주도록 "무엇을 말할지" 를 한 곳에서 만든다.
// 그리는 쪽(gfx/coins.js drawCoinTip · 주머니 미리보기 카드 · 이벤트 결과 칩)은 이 모델의 필드를 그대로 쓴다.
import { faceOddsPct } from '../shared/toss.js';
import { tipParts, faceTipText, jackpotTipOf, coinSubline } from './gfx/coinfaces.js';
import { faceSentence } from './gfx/facetone.js';
import { stratChips, stratTipText, jobTipText } from './strat.js';
import { curseChipOf } from './gfx/cursechip.js';
import { tagText } from './tags.js';
import { coinDisplayName, coinNameText } from './coinname.js';

const HEAT_LEAD = /^🔥(\d+)\s*/;
const RARITY_LABEL = { basic: '기본', common: '일반', uncommon: '고급', rare: '희귀', curse: '저주' };
const FACE_LABEL = { H: '앞면', T: '뒷면' };

// 열기 배지 토큰("🔥3"·"🔥→3")은 한 토막 — 쪼개면 불꽃과 숫자가 따로 그려진다(FX58).
const DIFF_SPLIT = /(🔥→?\d+|\d+)/u;

/** 문구 속 수치만 뽑는다("피해 6×2회" → [6,2], "🔥1 방어 4" → [1,4]) — 강화 전/후 비교용. */
export const numsOf = (text) => (String(text || '').match(/\d+/g) || []).map(Number);

/**
 * 강화 전→후 차이: [{ text, changed }] 토막. 숫자가 달라진 곳만 changed=true(변화 색 강조용). 같은 문구면 [].
 * 토막 단위는 숫자/비숫자 — "피해 6" → "피해 8" 이면 after = [{피해 }, {8, changed}].
 */
export function diffParts(from, to) {
  if (!from || !to || from === to) return [];
  const a = String(from).split(DIFF_SPLIT);
  const b = String(to).split(DIFF_SPLIT);
  if (a.length !== b.length) return [{ text: String(to), changed: true }];
  return b.map((t, i) => ({ text: t, changed: t !== a[i] })).filter((p) => p.text !== '');
}

/** 확률 한 줄: "앞 60% · 뒤 40% · 잭팟 5%"(pct = faceOddsPct 결과). */
export const oddsLine = (pct) => `앞 ${pct.H}% · 뒤 ${pct.T}% · 잭팟 ${pct.E ? `${pct.E}%` : '없음'}`; // FX67: 0% = 잭팟 없음 코인(jackpotChance 0)

/**
 * 상점 하단 패널의 코인 머리글(FX75): 부제(희귀도·유형·태그, 확률 없음)와 독립 확률 줄(앞·뒤·잭팟)을 따로 준다.
 * 예전엔 부제 한 줄에 `앞면 N%` 만 실어 뒤·잭팟이 빠졌다 — 확률은 항상 모델의 oddsText 로 한 줄을 차지한다.
 */
export function shopCoinPanel(view, { rarity, tags = '' } = {}) {
  const tp = tipParts(view, {});
  return { sub: coinSubline(view, { rarity, odds: false, tags }), oddsText: oddsLine(faceOddsPct(tp.pH, tp.pJ)) };
}

/** 기본 툴팁이 가진 필드(FX41) — 이 밖의 것(태그·상세 풀이·키워드)은 상세에서만. */
export const BASIC_FIELDS = Object.freeze(['id', 'level', 'name', 'nameText', 'display', 'odds', 'oddsText', 'jackpotText', 'curse', 'faces']);

/**
 * 코인 툴팁/상세 모델. opts.level = 'basic'(기본: 이름·확률·저주 발동 조건·앞/뒤 불꽃+효과 한 줄) | 'detail'(기본 + 태그·면 상세·키워드). view = content.coinView(card)(강화 반영), before = 강화 전 view(선택, 강화 차이 표시용).
 * opts.face = 'H'|'T' 로 특정 면만 강조(face 필드의 focus).
 * 반환:
 *  { id, name, rarity, rarityLabel, subFlags, chips:[{kind:'tag'|'job'|'curse'|'merged', text, tag?}],
 *    faces:{ H:{label,text,heat,up,diff}, T:{...} }, odds:{H,T,E}|null, jackpotTip, curse:chip|null, upgraded:['H','T'], tagLine }
 */
export function coinTooltipModel(view, { before = null, face = null, level = 'detail' } = {}) {
  const tp = tipParts(view, {});
  const faces = {};
  const upgraded = [];
  for (const f of ['H', 'T']) {
    const fv = view.faces[f];
    const text = faceTipText(view, f);
    const heatM = HEAT_LEAD.exec(fv ? fv.text || '' : '');
    const bf = before && before.faces[f] ? faceTipText(before, f) : null;
    const up = !!(fv && fv.up);
    if (up) upgraded.push(f);
    faces[f] = { label: FACE_LABEL[f], text, heat: heatM ? Number(heatM[1]) : null, up, diff: up && bf && bf !== text ? { from: bf, to: text, parts: diffParts(bf, text) } : null, focus: face === f, sentence: faceSentence(fv ? fv.text || '' : '', fv) };
  }
  const chips = [];
  for (const c of stratChips(view)) chips.push({ kind: 'tag', text: stratTipText({ strat: [c.tag] }).replace(/^전략: /, ''), tag: c.tag, primary: c.primary });
  if (view.job && view.jobInfo) chips.push({ kind: 'job', text: jobTipText(view) });
  if (view.merged) chips.push({ kind: 'merged', text: '합성됨' });
  const curse = curseChipOf(view);
  if (curse) chips.push({ kind: 'curse', text: curse.label, timing: curse.timing });
  const odds = view.heads === undefined ? null : faceOddsPct(tp.pH, tp.pJ);
  if (level === 'basic') {
    const bf = {};
    for (const f of ['H', 'T']) { const { label, text, heat, up, diff } = faces[f]; bf[f] = { label, text, heat, up, diff }; }
    return { id: view.id, level: 'basic', name: view.name, nameText: coinNameText(view), display: coinDisplayName(view), odds, oddsText: odds ? oddsLine(odds) : '', jackpotText: view.jackpotText || '', curse, faces: bf };
  }
  return {
    level: 'detail',
    oddsText: odds ? oddsLine(odds) : '',
    id: view.id,
    name: view.name,
    nameText: coinNameText(view), // FX35: "◆ 이름++"
    display: coinDisplayName(view),
    rarity: view.rarity,
    rarityLabel: RARITY_LABEL[view.rarity] || view.rarity,
    subFlags: tp.subFlags,
    chips,
    faces,
    odds,
    jackpotTip: jackpotTipOf(view),
    jackpotText: view.jackpotText || '', // FX44: 잭팟 분기 코인의 잭팟 줄(없으면 '')
    curse,
    upgraded,
    tagLine: view.tags && view.tags.length ? tagText(view.tags) : '',
  };
}

/** 강화 전 view(같은 코인에서 face 면만 강화를 뺀다). 이미 강화 안 된 면이면 null. */
export function beforeUpgradeView(content, card, face) {
  if (!card || !card.up || !card.up[face]) return null;
  return content.coinView({ ...card, up: { ...card.up, [face]: 0 } });
}

/**
 * 이벤트 결과 칩의 코인 참조({id, inst}) → { view, diff, gone }. 주머니에 있으면 지금(강화 반영) 모습, 없으면(제거·합성으로 사라짐) 기본 모습.
 * diff = 강화된 면마다 { from, to, parts } — drawCoinTip 의 opts.diff.
 */
export function coinTipFor(content, run, ref) {
  const card = run && run.pouch ? run.pouch.cards.find((c) => c.inst === ref.inst) : null;
  const base = { id: ref.id, up: { H: 0, T: 0 }, merged: false };
  if (!card) { try { return { view: content.coinView(base), diff: null, gone: true }; } catch { return { view: content.coinView({ ...base, id: 'BAS_jab' }), diff: null, gone: true }; } }
  const view = content.coinView(card);
  const diff = {};
  for (const f of ['H', 'T']) {
    const b = beforeUpgradeView(content, card, f);
    if (!b) continue;
    const m = coinTooltipModel(view, { before: b });
    if (m.faces[f].diff) diff[f] = m.faces[f].diff;
  }
  return { view, diff: Object.keys(diff).length ? diff : null, gone: false };
}

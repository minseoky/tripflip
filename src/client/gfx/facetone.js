// FX33: 면 문구 "조건 ▶ 성공 or 실패" 의 구간 색·풀어쓰기(순수). 색 토큰은 FX31(상태 문구 색)과 공유하는 팔레트 자리 — 먼저 있는 쪽을 쓴다.
// 구조: 데이터 text 는 faceTextPlain 문자열이고, 엔진(migrate.js faceText)이 같은 구간을 세그먼트로 낸다. 클라이언트 뷰에는 문자열만 있으므로
// toneMap 이 ▶·or·+가산항·(소진) 표지로 같은 구간을 되찾는다(슬래시 분수 오독이 없어져 표지가 모호하지 않다).
import { PAL } from '../text.js';

/** 구간 → 팔레트 인덱스. 색만으로 구분하지 않는다: ▶·or 글자, 가산항의 '+', 소진의 괄호가 함께 있다(FX19 규칙). */
export const TONE = Object.freeze({ cond: 14, good: 17, or: 30, else: 25, add: 27, consume: 24 });
export const toneColor = (t) => (TONE[t] === undefined ? null : PAL[TONE[t]]);

// 대비(WCAG): 어두운 패널 위 글자색 대비 비
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

const ARROW = '▶';
const OR_RE = /(^|[\s])or(?=[\s]|$)/;
const ADD_RE = /\+(?!\d)[^·\n]*?(?=\(소진\)| · | or |\n|$)/g;
const CONSUME = '(소진)';

/** 줄바꿈이 들어간 전체 문구(lines.join('\n'))의 글자별 구간 배열. heat·text·cond·arrow·good·or·else, 위에 add·consume 을 덮는다. */
export function toneMap(full) {
  const s = String(full || '');
  const tone = new Array(s.length).fill('text');
  const heat = /^🔥\d+\s*/u.exec(s);
  const heatLen = heat ? heat[0].length : 0;
  for (let i = 0; i < heatLen; i++) tone[i] = 'heat';
  const ai = s.indexOf(ARROW);
  if (ai >= 0) {
    const pre = s.slice(heatLen, ai);
    const dot = pre.lastIndexOf('·'); // "뽑기 1 · 잭팟 ▶" — 조건 앞의 무조건 효과는 text
    const condStart = heatLen + (dot >= 0 ? dot + 1 : 0);
    for (let i = condStart; i < ai; i++) tone[i] = /\s/.test(s[i]) ? 'text' : 'cond';
    tone[ai] = 'arrow';
    const rest = s.slice(ai + 1);
    const m = OR_RE.exec(rest);
    const orAt = m ? ai + 1 + m.index + m[1].length : -1;
    for (let i = ai + 1; i < s.length; i++) {
      if (/\s/.test(s[i])) { tone[i] = 'text'; continue; }
      if (orAt >= 0 && i >= orAt && i < orAt + 2) tone[i] = 'or';
      else tone[i] = orAt >= 0 && i > orAt ? 'else' : 'good';
    }
  }
  for (const m of s.matchAll(ADD_RE)) for (let i = m.index; i < m.index + m[0].length; i++) if (tone[i] !== 'or') tone[i] = 'add';
  for (let at = s.indexOf(CONSUME); at >= 0; at = s.indexOf(CONSUME, at + 1)) for (let i = at; i < at + CONSUME.length; i++) tone[i] = 'consume';
  return tone;
}

/** 문구 → 세그먼트 [{t,s}](같은 구간 연속). 이어 붙이면 원문. 엔진 faceText 세그먼트와 같은 t 어휘(side 는 생략). */
export function parseFaceText(text) {
  const s = String(text || '');
  const tone = toneMap(s);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const t = tone[i];
    const last = out[out.length - 1];
    if (last && (last.t === t || (/\s/.test(s[i]) && last.t !== 'heat'))) last.s += s[i]; else out.push({ t, s: s[i] });
  }
  return out;
}

/**
 * "조건 ▶ 성공 or 실패" 면 문구를 줄로 나눈다: 조건 / "▶ 성공 or 실패" (▶ 는 결과 줄 맨 앞 — 조건 줄이 꽉 차도 화살표만 덩그러니 남지 않는다).
 * 성공 or 실패 가 한 줄(17자)을 넘으면 세 줄(조건 / ▶ 성공 / or 실패) — 감기다 or 가 줄 끝에 매달리지 않게. 짧은 조건 문구(전체 16자 이하)는 그대로.
 */
export const breakFaceText = (text) => {
  const t = String(text || '');
  if (!t.includes(' ▶ ') || [...t].length <= SHORT_FACE) return t;
  const [cond, out] = t.split(' ▶ ');
  return `${cond}\n▶ ${[...out].length > OR_LINE_MAX && out.includes(' or ') ? out.replace(' or ', '\nor ') : out}`;
};
const OR_LINE_MAX = 17;
const SHORT_FACE = 16;

/** 열기 접두·조건·성공·실패로 쪼갠다: { heat, pre, cond, good, els } — 조건이 없으면 cond=null. */
export function splitFace(text) {
  let t = String(text || '');
  const hm = /^🔥(\d+)\s*/u.exec(t);
  const heat = hm ? Number(hm[1]) : 0;
  if (hm) t = t.slice(hm[0].length);
  const ai = t.indexOf(` ${ARROW} `);
  if (ai < 0) return { heat, pre: '', cond: null, good: t, els: null };
  let head = t.slice(0, ai);
  const tail = t.slice(ai + 3);
  const dot = head.lastIndexOf(' · ');
  let pre = '';
  if (dot >= 0) { pre = head.slice(0, dot); head = head.slice(dot + 3); }
  const oi = tail.indexOf(' or ');
  return { heat, pre, cond: head, good: oi < 0 ? tail : tail.slice(0, oi), els: oi < 0 ? null : tail.slice(oi + 4) };
}

const COND_PHRASE = [
  [/^(앞면|뒷면|잭팟) (\d+)연속$/, (m) => `${m[1]}이 ${m[2]}번 연속이면`],
  [/^잭팟$/, () => '잭팟이면'],
  [/^연속 (\d+) 이상$/, (m) => `같은 면이 ${m[1]}번 이상 연속이면`],
  [/^열기 (\d+) 이상$/, (m) => `열기가 ${m[1]} 이상이면`],
  [/^손에 저주$/, () => '손에 저주 코인이 있으면'],
  [/^판에 저주$/, () => '판 위에 저주 코인이 있으면'],
  [/^([앞뒤잭]{2,})$/, (m) => `판 위 마지막 ${m[1].length}장이 ${[...m[1]].join('·')} 순서이면`],
];
const condPhrase = (c) => { for (const [re, f] of COND_PHRASE) { const m = re.exec(c); if (m) return f(m); } return `${c}이면`; };

const EFFECT_PHRASE = [
  [/^모든 적 피해 (\d+)(.*)$/, (m) => `모든 적에게 피해 ${m[1]}${m[2]}`],
  [/^전체 피해 (\d+)(.*)$/, (m) => `모든 적에게 피해 ${m[1]}${m[2]}`],
  [/^적 하나 피해 (\d+)(.*)$/, (m) => `적 하나에게 피해 ${m[1]}${m[2]}`],
  [/^무작위 적 피해 (\d+)(.*)$/, (m) => `무작위 적에게 피해 ${m[1]}${m[2]}`],
  [/^피해 (\d+)(.*)$/, (m) => `적 하나에게 피해 ${m[1]}${m[2]}`],
  [/^회복 (\d+)$/, (m) => `체력 ${m[1]} 회복`],
  [/^뽑기 (\d+)$/, (m) => `코인 ${m[1]}장 뽑기`],
];
const effectPhrase = (e) => { for (const [re, f] of EFFECT_PHRASE) { const m = re.exec(e); if (m) return f(m); } return e; };
const listPhrase = (s) => s.split(' · ').map(effectPhrase).join(', ');

const VANISH_COST = /^손의 저주 코인 (\d+)장 소멸$/;
const doing = (e, only) => (/^뽑기 \d+$/.test(e) ? `코인 ${e.slice(3)}장${only ? '만' : '을'} 뽑아요`
  : /^식히기 \d+$/.test(e) ? `열기를 ${e.slice(4)}${only ? '만' : ''} 식혀요` : `${listPhrase(e)} 효과${only ? '만' : ''} 나와요`);

/**
 * FX32: "(소진)" 이 어떤 값을 0으로 만드는지 한 문장으로(엔진: 그 효과의 수치를 계산하는 즉시 0 — battle.js amountOf → doConsume). 없으면 ''.
 * 정산 배수는 정산을 시작할 때 이미 정해져 있어 영향 없고, 같은 정산에서 뒤에 오는 코인만 0을 읽는다.
 */
const STATUS_JOSA = { 용해: ['를', '가'], 취약: ['을', '이'], 약화: ['를', '가'], 힘: ['을', '이'], 가시: ['를', '가'] }; // [목적격, 주격]
export function consumeSentence(text) {
  if (!/\(소진\)/.test(text)) return '';
  const out = [];
  if (/열기(?:[×÷]\d+)*\(소진\)/.test(text)) out.push('피해를 계산하고 나면 열기가 0이 돼요(소진). 정산 중 뒤에 오는 코인은 0으로 읽어요.');
  if (/\+방어(?:[×÷]\d+)*\(소진\)/.test(text)) out.push('피해를 계산하고 나면 내 방어가 0이 돼요(소진).');
  const st = /적 (용해|취약|약화|힘|가시)(?:[×÷]\d+)*\(소진\)/.exec(text);
  if (st) out.push(`피해를 계산하고 나면 적의 ${st[1]}${STATUS_JOSA[st[1]][1]} 사라져요(소진).`);
  return out.join(' ');
}

/**
 * 툴팁 풀어쓰기 한 문장(조건·실패·소멸·복제). 구조가 없는 면(조건도 복제도 없음)이면 ''.
 * 예) "뒷면이 3번 연속이면 모든 적에게 피해 12, 아니면 적 하나에게 피해 4."
 */
export function faceSentence(text, face = null) {
  const f = splitFace(text);
  const parts = [];
  // 정의가 있으면(코인 뷰 면) 추가 코인의 자리·기한을 정의에서 읽는다(addCoin: 기본 temp — 이번 전투 동안만, to = 손(기본)·버린 더미·뽑을 더미)
  const adds = [];
  const scan = (list) => { for (const e of list || []) { if (e.op === 'addCoin') adds.push(e); if (e.op === 'if') { scan(e.then); scan(e.else); } if (e.op === 'repeat') scan(e.effects); } };
  if (face) { scan(face.instant); scan(face.payout); }
  if (f.cond) {
    const vm = VANISH_COST.exec(f.cond);
    if (vm) {
      parts.push(`손에 저주 코인이 있으면 그중 무작위 ${vm[1]}장을 이번 전투 동안 없애고 ${doing(f.good, false)}.`);
      if (f.els) parts.push(`없으면 ${doing(f.els, true)}.`);
    } else {
      parts.push(`${f.pre ? `${listPhrase(f.pre)}. ` : ''}${condPhrase(f.cond)} ${listPhrase(f.good)}${f.els ? `, 아니면 ${listPhrase(f.els)}` : ''}.`);
    }
  }
  const body = `${f.pre} ${f.good} ${f.els || ''}`;
  if (!f.cond && /(^| · )이 코인 소멸/.test(String(text))) parts.push('이 코인은 이번 전투 동안만 사라져요. 다음 전투에는 주머니에 돌아와 있어요.');
  const hv = /손에서 코인 (\d+)장 소멸/.exec(String(text));
  if (hv) parts.push(`손에서 무작위 코인 ${hv[1]}장이 이번 전투 동안만 사라져요. 다음 전투에는 주머니에 돌아와 있어요.`);
  if (/이 코인 복제|직전 코인 복제/.test(body)) {
    const who = /직전 코인 복제/.test(body) ? '직전 코인' : '이 코인';
    parts.push(`복제: ${who}과 같은 면의 복제 코인이 이번 전투 동안 판 위에 한 장 더 놓여요. 열기는 오르지 않고, 정산하면 사라져요.`);
  }
  const cs = consumeSentence(String(text));
  if (cs) parts.push(cs);
  if (adds.length) {
    const e = adds[0];
    const where = e.to === 'discard' ? '버린 더미에' : e.to === 'draw' ? '뽑을 더미에' : '손에';
    parts.push(e.temp === false ? `추가한 코인은 ${where} 들어오고 주머니에도 남아요.` : `추가한 코인은 이번 전투 동안만 ${where} 들어와요. 다음 전투에는 없어요.`);
  }
  return parts.join(' ');
}

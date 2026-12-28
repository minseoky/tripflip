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

/** "조건 ▶ 성공 or 실패" 면 문구를 두 줄(조건 / 성공 or 실패)로 — 실패 쪽이 있을 때만(없으면 감기는 대로). */
export const breakFaceText = (text) => {
  const t = String(text || '');
  return t.includes(' ▶ ') && / or /.test(t) ? t.replace(' ▶ ', ' ▶\n') : t;
};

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
 * 툴팁 풀어쓰기 한 문장(조건·실패·소멸·복제). 구조가 없는 면(조건도 복제도 없음)이면 ''.
 * 예) "뒷면이 3번 연속이면 모든 적에게 피해 12, 아니면 적 하나에게 피해 4."
 */
export function faceSentence(text) {
  const f = splitFace(text);
  const parts = [];
  if (f.cond) {
    const vm = VANISH_COST.exec(f.cond);
    if (vm) {
      parts.push(`손에 저주 코인이 있으면 그중 ${vm[1]}장을 이번 전투 동안 없애고 ${doing(f.good, false)}.`);
      if (f.els) parts.push(`없으면 ${doing(f.els, true)}.`);
    } else {
      parts.push(`${f.pre ? `${listPhrase(f.pre)}. ` : ''}${condPhrase(f.cond)} ${listPhrase(f.good)}${f.els ? `, 아니면 ${listPhrase(f.els)}` : ''}.`);
    }
  }
  const body = `${f.pre} ${f.good} ${f.els || ''}`;
  if (/이 코인 복제|직전 코인 복제/.test(body)) {
    const who = /직전 코인 복제/.test(body) ? '직전 코인' : '이 코인';
    parts.push(`복제: ${who}과 같은 면의 복제 코인이 이번 전투 동안 판 위에 한 장 더 놓여요. 열기는 오르지 않고, 정산하면 사라져요.`);
  }
  return parts.join(' ');
}

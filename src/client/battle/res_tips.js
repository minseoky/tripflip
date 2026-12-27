// 자원(모조·행운·트립·콜)·공명 툴팁 문구(순수·DOM 없음): "이렇게 차요" 목록 + 「최근 변화」 3줄 + 공명 단계표.
// 수치는 content.constants(STREAK_BONUS·STREAK_TIERS·BASE_MOJO)와 현재 전투 상태(modifiers·유물·종족)에서 읽는다.
import { streakRewards } from '../../shared/toss.js';
import { recentLines, RES_NAME } from './resource_log.js';

const ON_TEXT = Object.freeze({
  streak: '공명이 이어질 때', tossed: '코인을 던질 때', turnStart: '턴 시작마다', afterBust: '배드 트립 뒤', beforeBust: '배드 트립 직전', call: '콜을 걸었을 때',
  edge: '가장자리가 나올 때', beforeCashout: '정산 직전', afterCashout: '정산 뒤', combatStart: '전투 시작 때', cloned: '복제할 때', enemyKilled: '적을 처치할 때',
  combatEnd: '전투 끝에', shuffle: '더미를 섞을 때', turnEnd: '턴 끝에',
});
const UNIT = Object.freeze({ mojo: '모조', luck: '행운', trip: '트립', calls: '콜' });
const safe = (fn) => { try { return fn(); } catch { return null; } };
const sgn = (n) => (n >= 0 ? `+${n}` : `−${-n}`);

/** 효과 목록(if/repeat 안까지)에서 op 인 효과의 n 합. 없으면 0. */
function opAmount(effects, op) {
  let sum = 0;
  const walk = (list) => {
    for (const e of list || []) {
      if (e.op === op) sum += e.n ?? 0;
      if (e.op === 'if') walk(e.then);
      if (e.op === 'repeat') walk(e.effects);
    }
  };
  walk(effects);
  return sum;
}

function triggerLine(t, op) {
  const n = opAmount(t.effects, op);
  if (!n) return null;
  const when = ON_TEXT[t.on] || '조건이 맞으면';
  const min = t.filter && t.filter.min ? `(${t.filter.min} 이상)` : '';
  return `${when}${min} ${UNIT[op]} ${sgn(n)}${t.oncePerTurn ? ' (턴당 1회)' : t.once ? ' (전투당 1회)' : ''}`;
}

/**
 * 지금 가진 것 중 자원 op(mojo|luck|calls|trip)에 관여하는 것. 반환 [{who, text}] (유물·종족·소모품·코인 순).
 * 턴 시작 보정(mojoPerTurn·luckPerTurn)은 modifiers 로 따로 다룬다.
 */
export function resourceSources(content, real, op) {
  const out = [];
  if (!content || !real) return out;
  const perTurn = { mojo: 'mojoPerTurn', luck: 'luckPerTurn' }[op];
  const fromDef = (who, def) => {
    if (!def) return;
    const m = def.modifiers || {};
    if (perTurn && m[perTurn]) out.push({ who, text: `매 턴 시작 ${UNIT[op]} ${sgn(m[perTurn])}` });
    if (op === 'mojo' && m.firstTurnMojo) out.push({ who, text: `첫 턴 ${UNIT[op]} ${sgn(m.firstTurnMojo)}` });
    if (op === 'calls' && m.calls) out.push({ who, text: `매 턴 콜 ${sgn(m.calls)}` });
    for (const t of def.triggers || []) { const l = triggerLine(t, op); if (l) out.push({ who, text: l }); }
    if (def.manual && opAmount(def.manual.effects, op)) out.push({ who, text: `눌러서 사용: ${UNIT[op]} ${sgn(opAmount(def.manual.effects, op))}` });
  };
  for (const id of real.relics || []) fromDef(`유물 「${safe(() => content.getRelic(id).name) || id}」`, safe(() => content.getRelic(id)));
  if (real.speciesId) fromDef(`종족 「${safe(() => content.getSpecies(real.speciesId).name) || real.speciesId}」`, safe(() => content.getSpecies(real.speciesId)));
  for (const id of real.items || []) {
    if (!id) continue;
    const d = safe(() => content.getItem(id));
    const n = d ? opAmount(d.effects, op) : 0;
    if (n) out.push({ who: `소모품 「${d.name}」`, text: `쓰면 ${UNIT[op]} ${sgn(n)}` });
  }
  const seen = new Set();
  for (const pile of [real.hand, real.drawPile, real.discardPile, real.vanishPile, real.table]) {
    for (const c of pile || []) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      const d = safe(() => content.getCoin(c.id));
      if (!d || !d.faces) continue;
      const n = ['H', 'T', 'E'].reduce((a, f) => a + (d.faces[f] ? opAmount(d.faces[f].instant, op) + opAmount(d.faces[f].payout, op) : 0), 0);
      if (n > 0) out.push({ who: `코인 「${d.name}」`, text: `효과로 ${UNIT[op]}를 올려요` });
    }
  }
  return out;
}

/** 기본 모조(턴 시작 목표치). */
export const baseMojo = (content, real) => (content.constants.BASE_MOJO ?? 3) + ((real && real.modifiers && real.modifiers.mojoPerTurn) || 0);

/** 공명 단계표: [{n, text, kind}] — 수치는 streakRewards(constants·streakBonus 보정)에서 읽는다. */
export function resonanceTiers(content, real) {
  const K = content.constants;
  const T = K.STREAK_TIERS || { bonus: 2, draw: 3, mojo: 4, call: 5 };
  const mod = (real && real.modifiers && real.modifiers.streakBonus) || 0;
  const at = (n) => streakRewards(n, mod, K);
  return [
    { n: T.bonus, kind: 'bonus', text: `이 코인 판돈 +${at(T.bonus).bonus}` },
    { n: T.draw, kind: 'draw', text: `코인 ${at(T.draw).draw}장 뽑기` },
    { n: T.mojo, kind: 'mojo', text: `모조 +${at(T.mojo).mojo}` },
    { n: T.call, kind: 'calls', text: `콜 +${at(T.call).calls}` },
  ];
}

/** 「공명 ×n」 툴팁 줄들(현재 단계까지는 강조색). colors = { on, off, head, dim }. */
export function resonanceLines(content, real, n, colors) {
  const lines = [
    { text: `공명 ×${n}`, color: colors.head, font: 'md' },
    { text: `같은 면이 ${n}번 이어졌어요(체인). 던질 때마다 이어진 수만큼의 보상을 받아요.`, color: colors.text },
  ];
  for (const t of resonanceTiers(content, real)) lines.push({ text: `×${t.n}  ${t.text}`, color: n >= t.n ? colors.on : colors.off, kw: false });
  lines.push({ text: '가장자리(에지)는 어느 면과도 이어져요.', color: colors.dim, gap: 2 });
  return lines;
}

/** 자원 툴팁에 붙는 「최근 변화」 줄들(비어 있으면 안내 한 줄). */
export function recentChangeLines(R, res, colors) {
  const rows = recentLines(R, res, 3);
  const out = [{ text: '최근 변화', color: colors.head, gap: 2 }];
  if (!rows.length) out.push({ text: '아직 변화가 없어요.', color: colors.dim, kw: false });
  for (const r of rows) out.push({ text: r, color: r.startsWith('+') ? colors.on : colors.off, kw: false });
  return out;
}

/** 모조 툴팁 줄들: 제목(모조 n/기본 m) · "모조는 이렇게 차요" · 최근 변화 3줄 · 푸시 설명. */
export function mojoLines(content, real, R, mojo, colors) {
  const base = baseMojo(content, real);
  const K = content.constants;
  const T = K.STREAK_TIERS || { mojo: 4 };
  const lines = [
    { text: `모조 ${mojo}/기본 ${base}`, color: colors.head, font: 'md' },
    { text: '모조는 이렇게 차요', color: colors.head },
    { text: `턴 시작: 자동으로 기본 ${base}까지 채워져요(남은 모조는 사라져요).`, color: colors.text, kw: false },
    { text: `공명 ×${T.mojo}: 모조 +1.`, color: colors.text, kw: false },
  ];
  const src = resourceSources(content, real, 'mojo');
  const shown = src.slice(0, 5);
  for (const s of shown) lines.push({ text: `${s.who}: ${s.text}`, color: colors.src, kw: false });
  if (src.length > shown.length) lines.push({ text: `…외 ${src.length - shown.length}개`, color: colors.dim, kw: false });
  if (!src.length) lines.push({ text: '일부 코인·유물·종족·소모품이 더 채워 줘요.', color: colors.dim, kw: false });
  lines.push(...recentChangeLines(R, 'mojo', colors));
  lines.push({ text: '모조가 모자라도 "한 번 더?" 푸시로 던질 수 있지만 트립이 +2 쌓여요.', color: colors.dim, gap: 2 });
  return lines;
}

export { RES_NAME };
